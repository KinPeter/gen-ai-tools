# ComfyUI Module

## Purpose

Batch image generation against a ComfyUI backend (local or a RunPod pod): build workflows from a YAML input, queue them, save the images, convert to JPG, log each generation to MongoDB.

## Entry points

- `batch.mjs` — `npm run comfy-batch -- <input-name>` (or `comfy-batch <input-name>` after `source ./session.sh`). Finds `<input-name>.yaml` by name anywhere under `<COMFY_ASSETS_PATH>/inputs`, runs every generated workflow sequentially, exits 1 if any job fails.
- `jobs/convert.mjs` — `npm run convert-all`: re-converts every PNG under the output folder (`COMFY_OUTPUT_PATH`, default repo-root `output/`) into the dist folder (`COMFY_DIST_PATH`, default repo-root `dist/`).

## Architecture

`batch.mjs` is a thin orchestrator: resolve config → build jobs from YAML → per job (queue, wait, save, upload log, convert, delete PNG) → free GPU memory.

| File                | Role                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `workflow-builder/` | Input YAML + base workflow JSON → queueable workflow JSON                                                                       |
| `jobs/comfy.mjs`    | `POST /prompt`, poll `GET /history/{id}`, fetch images via `GET /view`, `POST /api/free`                                        |
| `jobs/save.mjs`     | Download images, write them to the output folder, delete PNG originals after conversion                                         |
| `jobs/convert.mjs`  | PNG → JPG with Sharp (quality 90), mirrors the output folder's subfolders into the dist folder                                  |
| `jobs/log.mjs`      | Build log entries from the final workflow, upload them to MongoDB                                                               |
| `jobs/config.mjs`   | Server URL + poll interval + `COMFY_ASSETS_PATH` asset folders                                                                  |
| `utils/`            | CLI args, filename/timestamp helpers, history→image collection, safe path resolution, asset lookup by name, asset-base defaults |

### Workflow builder

Pipeline in `workflow-builder/workflow.mjs`: parse YAML → `validateJobData` → `expandPrompts` (merge block settings into each prompt entry) → `expandBraceVariants` → for each item × `tries`: `structuredClone(base)` → `applyOverrides`.

**Input YAML rules:**

- Top-level list of blocks; each block needs `base-workflow` and a non-empty `prompts` list. Per-prompt entries inherit the block's settings and override them (no merging — `prompt`, `negative-prompt`, `loras`, `inputs` are replaced wholesale).
- `base-workflow: <name>` loads `<COMFY_ASSETS_PATH>/workflows/<name>.json` (`.json` optional, found by name at any depth). Each base file is read once per run and cached.
- `prompt` / `negative-prompt` are lists of parts joined with `, ` and appended to the base CLIP text; blank parts are dropped.
- Brace variants: `{a, b}` inside a prompt string expands to one workflow per option; multiple groups → cartesian product. Nested braces are not parsed, single-option braces stay literal. A fixed `seed` is dropped when expansion yields more than one variant.
- `seed`: finite number or `"random"`. A fixed seed is only kept when `tries` is unset or `1`; `tries > 1` always randomizes. The base workflow's seed is never reused.
- `loras`: list of `{name, strength}` (≥ 1 entry) — creates `Lora_1..Lora_N` nodes chained after the base workflow's model loader: `LoraLoader` on a `CheckpointLoaderSimple` (`strength` applied to both `strength_model` and `strength_clip`) or `LoraLoaderModelOnly` on a `UNETLoader` (`strength_model` only, no `clip` link). Every node that referenced the loader moves to the last LoRA — model output always, CLIP output only on a checkpoint, VAE never — so a `ModelSamplingAuraFlow` shift node is rewired too and the sampler keeps reading it. Requires a `CheckpointLoaderSimple` or `UNETLoader` node.
- `clip-skip`: overrides `stop_at_clip_layer` on an existing `CLIPSetLastLayer`, otherwise creates a `ClipSkip_Base` node after the model loader and rewires both CLIP text nodes to it. Applied after LoRAs, so the clip source is the last LoRA when LoRAs are present. Creating the node needs a `CheckpointLoaderSimple` (the CLIP output comes from the checkpoint), so `clip-skip` on a `UNETLoader` base fails with an error instead of dangling the CLIP nodes.
- `inputs` (`workflow-builder/input-images.mjs`): block-level list of reference-image file names for an img2img base, applied in YAML order. `filenames[0]` replaces the filename on the base chain's `LoadImage` and, with one name only, nothing else changes. Each extra name appends a complete chain after the base chain's negative `ReferenceLatent`: `LoadImage_N` → `ImageScaleToTotalPixels_N` → `VAEEncode_Reference_N` → `ReferenceLatent_Positive_N` / `ReferenceLatent_Negative_N`, copying the scaling settings from the base chain's `ImageScaleToTotalPixels` and its VAE link, conditioning each image from the previous image's same-side node, and the KSampler's `positive` / `negative` then re-read the last pair. Names must be bare file names with an extension (`INPUT_IMAGE_FILE_NAME` in `validation.mjs`), never a path or URL, and the file must already sit in the ComfyUI server's `input/` folder — the batch never uploads one and the asset tree is never searched for it. The chain is found by `class_type` with the conventional labels tried first, and the `ReferenceLatent` ends come from the sampler's own links, so a base that names the single-node kinds differently still works. A base missing any of the four kinds fails with the node names before anything is written, leaving the workflow untouched. `validateInputImages` runs on the blocks only (`expandPrompts` revalidates `prompt`, `negative-prompt`, `loras`, `clip-skip`, `seed`, `tries`), so a per-prompt `inputs` list reaches `applyOverrides` unvalidated.
- `upscaler` (`workflow-builder/upscale.mjs`): block-level optional string naming the upscaler model file (`upscaler-filename.safetensors`), placed on the loader's `inputs.model_name`. When present, inserts an `UpscaleModelLoader` + `ImageUpscaleWithModel` pair after the base workflow's `VAEDecode` — the upscale node reads that node's image output and the `SaveImage` node reads the upscale node's output (the SaveImage link is rewired to `["ImageUpscaleWithModel", 0]`). All bases carry a `VAEDecode` and a `SaveImage`, so it applies to every base; a base missing either fails with the node names before anything is written. `validateUpscaler` runs on the blocks only (never re-validated per prompt), so a per-prompt `upscaler` reaches `applyOverrides` unvalidated — keep it on the block.
- `save-originals`: block-level boolean (validated on the block, `validateSaveOriginals` in `validation.mjs`); never reaches the workflow — only keeps PNG originals after conversion when `COMFY_KEEP_ORIGINALS` is false. `true` keeps them, `false`/absent changes nothing, and the env var always wins.
- **Base workflow contract for `inputs`:** a base that takes images carries exactly one `LoadImage` → `ImageScaleToTotalPixels` → `VAEEncode_Reference` → `ReferenceLatent` pair that its KSampler reads on both sides, and that chain's labels are either unlabeled or numbered `_1`. Together those two rules keep the `_2.._N` labels the override appends collision-free. A base with a second reference chain, or with its one chain labeled `_2` or higher, sits outside the contract: the appended `_2` then seeds from the node it replaces under its own label, so it conditions from itself and the conditioning path cycles. What the builder does there is undefined and deliberately untested. `comfyui/workflows/example-img2img-workflow.json` is not a base workflow — it is the finished two-image graph a two-filename `inputs` run builds, carrying both the `_1` and the `_2` chains — so the e2e suite drives `test/comfyui/workflows/base-workflows/img2img-base.json` instead: the same graph reduced to the one `_1` chain a real img2img base carries, with its scaling settings changed from the example's so the copied values cannot be mistaken for hard-coded defaults. The unit tests build single-chain bases inline for the same reason.
- `tries`: integer ≥ 1, default 1 — each try is a separate queued workflow.
- `size` (`{width, height}`), `steps`, `cfg`, `sampler`, `scheduler`, `filename-prefix`, `output-folder` are optional; omitted values keep the base workflow's.
- Nodes are located by `class_type` (`KSampler`, `EmptyLatentImage`, `SaveImage`, plus the base's model loader — `CheckpointLoaderSimple` or `UNETLoader`, found by `findModelLoader` in table order); positive/negative CLIP nodes are resolved from the sampler's `positive`/`negative` links, falling back to `PositiveCLIP_Base` / `NegativeCLIP_Base`, and so are the `ReferenceLatent` ends the `inputs` override chains from. New base workflows must keep those node types, and a base that takes `inputs` must carry the single reference-image chain stated above.
- Checkpoint-free base workflows are supported (`example-unet-base-workflow`: `UNETLoader` + `CLIPLoader` + `VAELoader`). `loras` works on them as `LoraLoaderModelOnly` nodes; `clip-skip` still requires a `CheckpointLoaderSimple` and fails loudly on a UNETLoader base. `inputs` is loader-independent: it copies whatever VAE link the base chain's `VAEEncode` already read (a checkpoint's index-2 VAE output or a second `VAELoader`), so it combines with `loras` and `clip-skip` on either kind.
- Images are always fetched through `GET /view` — the code never assumes access to the ComfyUI server's disk.

### Job execution

- `queuePrompt(server, workflow)` → `promptId`
- `waitForCompletion(server, promptId, { pollIntervalMs, timeoutMs })` → `historyEntry` (default 5 s poll, 15 min timeout)
- `fetchImage(server, { filename, subfolder, type })` → `Buffer`
- `saveOutputs({ server, destBaseDir, shouldKeepOriginals, input, historyEntry })` → `[{ filename, destDir }]`
- `addToLog({ logPath, logEntries, job, saved, promptId, historyEntry, dbConnection })` → uploads entries to MongoDB (local JSON writing is disabled)
- `convertOutputs(saved, { outputBaseDir, distBaseDir })` → JPGs
- `cleanupOriginals(saved)` → deletes the saved PNGs and any directory left empty
- `freeMemory(server, { freeMemory, unloadModels })` / `requestMemoryCleanup(server)` — the latter is called once at the end of a run and is non-fatal

### Output conventions

- Raw image: `<output>/<output-folder>/<prefix>_YYYYMMDDHHmmss.<ext>` (`_<n>` for multi-image jobs); the extension comes from the ComfyUI filename; `<output>` is repo-root `output/` unless `COMFY_OUTPUT_PATH` is set (see `comfyui/utils/paths.mjs`)
- JPG: `<dist>/<output-folder>/<prefix>_YYYYMMDDHHmmss.jpg` (mirrors the output folder's subfolders); `<dist>` is repo-root `dist/` unless `COMFY_DIST_PATH` is set (see `comfyui/utils/paths.mjs`)
- PNG originals are deleted after conversion unless `COMFY_KEEP_ORIGINALS=true` or the block's `save-originals: true` input option is set (the env var always wins)
- Log entry per image, keyed in MongoDB by the extension-stripped filename: input settings plus `model` (the `ckpt_name` of the checkpoint, or the `unet_name` of a `UNETLoader` base workflow), `prompt`, `negative-prompt`, `steps`, `cfg`, `sampler`, `scheduler`, `seed`, `filename`, `generatedIn` (`m:ss`, from the `execution_start`/`execution_success` status messages), `comfyJobId`
- `<output>/logs/<input>_<run-ts>.json` is still created empty at the start of a run (subfolder inputs keep their relative subfolder)

### Path safety

`utils/paths.mjs` → `resolveOutputPath()` reads `COMFY_OUTPUT_PATH` (must be absolute when set, repo-root `output/` fallback) and `resolveDistPath()` reads `COMFY_DIST_PATH`; `utils/paths.mjs` → `resolveDestDir()` sanitizes `output-folder`: values that escape the base directory are ignored with a warning and fall back to the base. The `utils/assets.mjs` file exports `findAssetPath(baseDir, name)`: the exact `<baseDir>/<name>` join is tried first (so `sub/<name>` means that file), then `baseDir` is searched breadth-first by file name — symlinked files are matched, symlinked folders and `node_modules`/`.git` are skipped, so the walk cannot cycle. It errors when nothing matches or the name matches twice, and when the name escapes `baseDir`; inputs and base workflows are located through it, so their depth under the asset folders is free and a file name has to be unique per tree. `utils/assets.mjs` owns the asset base: `resolveAssetPaths(env)` reads `COMFY_ASSETS_PATH` (must be absolute when set) and exports `REPO_ASSET_DIRS` for the `comfyui/` fallback.

### Config

`jobs/config.mjs`: `runpod/.active-pod.json` → `comfyUrl` (written by `start-pod`) wins over `COMFY_SERVER` from `.env`; neither set → exit 1. `COMFY_POLL_INTERVAL_MS` defaults to 5000 and must be an integer ≥ 1. `COMFY_OUTPUT_PATH` names the local output folder the batch writes PNGs and run logs to — absolute when set, repo-root `output/` when unset or blank; `resolveOutputPath()` in `utils/paths.mjs` is the single owner of that base. `COMFY_ASSETS_PATH` names the asset base the batch reads from — absolute when set, `comfyui/` in this repo when unset or blank; `loadConfig()` reports `assetsPath`, `inputsDir` (`<assets>/inputs`) and `workflowsDir` (`<assets>/workflows`), and `utils/assets.mjs` is the single owner of that base. Logging needs `MONGODB_URI` (`logging/mongodb/client.mjs`).

### Testing

Unit tests mirror the source under `test/comfyui/` (`workflow-builder/`, `jobs/`, `utils/`, `cli/`). E2E golden-file tests cover the full YAML → workflow JSON pipeline (`test/comfyui/workflows/`, 44 input/golden pairs; fixture bases include checkpoint-free `unet-base` / `unet-with-lora` / `unet-with-shift` mirrors of the `example-unet-*` workflows and `img2img-base`, the `example-img2img-workflow` graph reduced to the single `_1` chain a base is allowed to carry); `generate-goldens.mjs` regenerates them with deterministic seeds and formats its output with Prettier, so regenerated goldens land in committed form. The goldens store node and input key order — after a workflow-builder change, regenerate, run the suite, and review the golden diffs; that diff is the key-order gate. The img2img pairs (`41`–`43`) additionally follow the `ReferenceLatent` chains out of the sampler, because `toEqual` compares neither key order nor reachability. The upscaler pair (`44`) drives `unet-base` (the checkpoint fixture bases carry no `VAEDecode` to anchor the pair to) and asserts the `UpscaleModelLoader` → `ImageUpscaleWithModel` splice between `VAEDecode` and `SaveImage` plus the key order of everything the builder injects. Every `comfyui/**/*.mjs` must pass the 90% per-file line coverage threshold.

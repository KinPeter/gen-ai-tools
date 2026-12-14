# ComfyUI batch generation

Describe prompts in a YAML file, run one command, and get images in `output/`/`dist/` plus a log entry per image in MongoDB. The `output/` folder is the repo-root `output/` unless `COMFY_OUTPUT_PATH` is set. Works against a local ComfyUI or a RunPod pod.

## Run

```sh
npm run comfy-batch -- <input-name>     # finds <input-name>.yaml under COMFY_ASSETS_PATH/inputs
npm run convert-all                     # re-convert every PNG in the output folder to dist/
```

Assets come from `COMFY_ASSETS_PATH` — inputs from its `inputs/` folder, base workflow JSONs from its `workflows/` folder. The variable must be an absolute path; unset or blank, both trees fall back to `comfyui/inputs/` and `comfyui/workflows/` in this repo, so the lookup never depends on the current directory. A name is tried as an exact path first (`comfy-batch archive/new-images`), otherwise it is found by file name at any depth (`comfy-batch new-images` finds `inputs/whatever/new-images.yaml`, `base-workflow: krea2` finds `workflows/new/krea2/krea2.json`); `node_modules/` and `.git/` are skipped, so point the variable at a dedicated assets folder rather than a whole ComfyUI installation. File names must be unique inside each tree — a duplicate is reported as ambiguous. Extensions are optional both ways, so `comfy-batch new-images.yaml` works too.

Pod lifecycle helpers (`start-pod`, `stop-pod`) are in [runpod/](../runpod/README.md); the batch only reads the pod's ComfyUI URL from its state file.

## What one run does

1. Resolve the ComfyUI server (active pod state `runpod/.active-pod.json`, written by `start-pod`, first, else `COMFY_SERVER`) and the asset base `COMFY_ASSETS_PATH`.
2. Parse the input YAML into one workflow per prompt × `tries` (brace variants multiply the count).
3. Queue each workflow (`POST /prompt`), poll `/history/{id}` until success, download the images via `/view`.
4. Save PNGs under `<output>/<output-folder>/` (default repo-root `output/`, override with `COMFY_OUTPUT_PATH`), convert to JPG in the dist folder (`COMFY_DIST_PATH`, default repo-root `dist/`; mirrors subfolders), then delete the PNGs unless `COMFY_KEEP_ORIGINALS=true` or the block's `save-originals: true` is set.
5. Upload a log entry per image to MongoDB (`gen-ai.image-logs`, keyed by the filename without extension).
6. Free GPU memory (`POST /api/free`) at the end.

## Input YAML

A list of blocks; each block shares its settings across a `prompts` list, and per-prompt entries override the block.

```yaml
- base-workflow: juggernaut # <COMFY_ASSETS_PATH>/workflows/juggernaut.json, required
  output-folder: rover-city # subfolder of the output folder
  filename-prefix: rover
  steps: 20
  cfg: 3.5
  size: { width: 832, height: 1216 }
  loras: # Lora_1..Lora_N chain after the base's model loader
    - name: nice-lora.safetensors
      strength: 1
  clip-skip: -2
  prompts:
    - tries: 4 # forces random seeds
      prompt:
        - glossy, soft light
        - woman, {black, blonde, red} hair # one workflow per option
      negative-prompt:
        - blurry, lowres
    - seed: 12345
      prompt:
        - vintage, broken clouds

- base-workflow: img2img-workflow # a base whose single LoadImage feeds an image encoder's images.image_1 slot
  inputs: # reference images, in YAML order — bare names in the server's input/ folder
    - first-reference.jpg
    - second-reference.jpg
  prompts:
    - prompt:
        - the two people from Figure 1 and Figure 2 posing together

- base-workflow: img2img-workflow # same base, one workflow set per image configuration
  input-variations: # one {inputs: [...]} list per entry; never combined with `inputs`
    - inputs:
        - person.jpg
        - dog1.jpg
    - inputs:
        - person.jpg
        - dog2.jpg
  prompts:
    - prompt:
        - the person from Figure 1 holding the plush dog from Figure 2
```

- `base-workflow`, `prompts` — required. Everything else is optional and falls back to the base workflow's values.
- `prompt` / `negative-prompt` parts are joined with `, ` and appended to the base CLIP text. A base without `CLIPTextEncode` nodes (the Qwen img2img bases) instead carries them on the `TextEncodeQwenImage21` encoder's `prompt` / `negative_prompt` inputs; a base with neither errors instead of silently dropping the text.
- `{a, b}` expands to one workflow per option; multiple groups give the cartesian product. A fixed `seed` is dropped when expansion yields more than one variant.
- `seed`: number (kept only when `tries` is unset or 1), `"random"`, or omitted (= random).
- `tries`: integer ≥ 1, default 1 — each try is a separate queued job.
- `loras`: at least one `{name, strength}`; per-prompt `loras` replace the block's entirely. Works on both loaders: `LoraLoader` after a `CheckpointLoaderSimple` (`strength` also sets `strength_clip`) or `LoraLoaderModelOnly` after a `UNETLoader` such as `example-unet-base-workflow` (`strength_model` only).
- `clip-skip`: overrides `stop_at_clip_layer`, creating a `CLIPSetLastLayer` node if the base has none; needs a `CheckpointLoaderSimple`, so it errors on a `UNETLoader` base.
- `save-originals`: block-level boolean (validated on the block); never reaches the ComfyUI endpoint — only keeps the PNG originals in the output folder after conversion, and only when `COMFY_KEEP_ORIGINALS` is false. `true` keeps them, `false` or absent changes nothing; `COMFY_KEEP_ORIGINALS=true` still wins.
- `inputs`: the reference images of an img2img base, applied in YAML order. The first name replaces the filename on the base's single `LoadImage` node; each extra name adds a `LoadImage_N` node and wires it into the next `images.image_N` slot of the image-encoder node the base `LoadImage` feeds (`TextEncodeQwenImage21` in the shipped bases) — the encoder keeps conditioning the `KSampler` on both sides, so no sampler link moves. Names are bare file names with an extension: no folder, no URL, and the image must already sit in the ComfyUI server's `input/` folder — the batch never uploads it and `COMFY_ASSETS_PATH` is never searched. Needs a base carrying exactly one `LoadImage` node feeding an `images.image_N` slot; a base without one, or with two, errors (`comfyui/workflows/example-img2img-workflow.json` shows such a base). A per-prompt `inputs` replaces the block's list, but only the block's is validated, so keep the list on the block.
- `input-variations`: block-level list of `{inputs: [...]}` entries — one image configuration per entry. Each variation runs the block's full `prompts` × brace variants × `tries` with that entry's list as its own `inputs` (the key itself is dropped from the generated jobs), and variations are the outer loop: all of variation 1's jobs queue before variation 2's. A block carries `inputs` **or** `input-variations`, never both, and each entry's list follows the same rules as `inputs`. A per-prompt `input-variations` is merged over the block's but never validated — keep it on the block.
- `upscaler`: optional block-level model filename (`4x-upscaler.safetensors`) used as the `model_name` of an `UpscaleModelLoader` node. When present, inserts an `UpscaleModelLoader` + `ImageUpscaleWithModel` pair between the base workflow's `VAEDecode` and `SaveImage` — the upscale node reads the VAEDecode's image output and SaveImage reads the upscale node's output. Needs a base carrying a `VAEDecode` and a `SaveImage` node (all shipped bases do); inserting it requires both and fails with the node names otherwise. Validated on the block only (non-empty string), never re-validated per prompt, so keep it on the block.

Full details: `input-guidelines.md` in the asset base (`<COMFY_ASSETS_PATH>/docs/`, not in this repo) and [example input](./inputs/input.example.yaml). Base workflow JSONs live under `<COMFY_ASSETS_PATH>/workflows/`.

## Outputs

| Path                                            | Contents                                       |
| ----------------------------------------------- | ---------------------------------------------- |
| `<output>/<folder>/<prefix>_YYYYMMDDHHmmss.png` | raw image (`_<n>` for multi-image jobs)        |
| `dist/<folder>/<prefix>_YYYYMMDDHHmmss.jpg`     | converted copy, mirrors `<output>/` subfolders |
| `<output>/logs/<input>_<run-ts>.json`           | created empty per run (entries go to MongoDB)  |

`<output>` is repo-root `output/` unless `COMFY_OUTPUT_PATH` is set (must be absolute).

## Environment (`.env`)

| Variable                 | Required                    | Description                                                                                      |
| ------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------ |
| `COMFY_SERVER`           | yes, unless a pod is active | ComfyUI base URL, e.g. `http://127.0.0.1:8188`                                                   |
| `COMFY_ASSETS_PATH`      | no (default `comfyui/`)     | Absolute asset base: its `inputs/` and `workflows/` trees are read by name at any depth          |
| `COMFY_OUTPUT_PATH`      | no (default `output/`)      | Absolute local output folder for raw PNGs and run logs                                           |
| `COMFY_POLL_INTERVAL_MS` | no (default `5000`)         | History poll interval while waiting                                                              |
| `COMFY_KEEP_ORIGINALS`   | no (default `false`)        | Keep the PNG originals after conversion; wins over the block-level `save-originals` input option |
| `MONGODB_URI`            | yes for logging             | MongoDB connection for log uploads                                                               |

## Tests

```sh
npm run test              # unit + golden-file e2e
npm run test:coverage     # 90% per-file line coverage required
```

Golden files under `test/comfyui/workflows/golden/` are regenerated with `node test/comfyui/workflows/generate-goldens.mjs` when the workflow builder changes.

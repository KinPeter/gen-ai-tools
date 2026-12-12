# comfyhelp/ AGENTS.md

## Purpose

The ComfyUI Help page served at `/comfyhelp` — a curated reference for image
generation with ComfyUI: diffusion-model file names and recommended sampling
settings, an image-sizes reference, and an upscaler-models reference. The
content is hand-maintained in a single self-contained `index.html`; there is no
build step, no JavaScript and no env var.

## Where the information comes from

**PRIMARY — the `gen-ai-assets` sibling repo**: the `gen-ai-assets` sibling
checkout of this repo.
Check here first for every section of the page:

| Source                   | Page section                                 |
| ------------------------ | -------------------------------------------- |
| `docs/flux2k-models.md`  | Diffusion models → Flux 2 Klein 9B           |
| `docs/krea2-models.md`   | Diffusion models → Krea 2 Turbo              |
| `docs/moss-models.md`    | Diffusion models → OpenMOSS (Moss Image) SFT |
| `docs/qwen2.1-models.md` | Diffusion models → Qwen 2.1                  |
| `docs/sdxl-models.md`    | Diffusion models → SDXL (Juggernaut XL)      |
| `docs/image-sizes.md`    | Image sizes                                  |
| `docs/upscalers.md`      | Upscalers                                    |

Each `*-models.md` note carries the base model filename and the recommended
sampling settings (steps, CFG, sampler, scheduler, image size) for its family.
The page is derived from these notes — same base model files, settings and
base-model links — but it is not a verbatim mirror: it lists only the
original/base model per family (deliberately dropping the notes' variant
CivitAI links), and it adds details resolved from official sources — exact
text-encoder/VAE filenames, CLIPLoader types and ComfyUI-docs links. Do not
"correct" the page toward the notes without checking with the user.

The base workflow JSONs under `workflows/` are the graph-level reference for
the same families — use them when updating sampling params or node settings:
`flux2k/f2k.json`, `krea2/krea2.json`, `moss/moss-sft.json`,
`qwen2.1/qwen2.1.json`, `sdxl/juggernaut.json` (variants like
`flux2k/moodyf2k.json` live alongside).

**FALLBACK — official documentation via web search**, only for something not
found in `gen-ai-assets`:

- ComfyUI docs — https://docs.comfy.org
- Comfy-Org on Hugging Face — https://huggingface.co/Comfy-Org (split_files
  trees for text encoders and VAEs)
- The original model developer's page on Hugging Face (e.g.
  `black-forest-labs/FLUX.2-klein-9b-kv-fp8`)

When the fallback is used, update the matching `gen-ai-assets` doc as well so
the two stay in sync, but definitely let the user know if you made changes
in the other repo.

## Page structure & conventions

Follow these when editing `index.html`:

- **Self-contained single file.** Inline `<style>` in the head, no external
  CSS/JS, no build step. The only external reference is the shared favicon at
  `/assets/favicon.ico`.
- **Accordions are native `<details>`/`<summary>`, all closed by default** (no
  `open` attribute). Main sections are `<details class="section">` with an
  `<h2 class="section-title">`; each model/upscaler family nests a
  `<details class="model">` inside the section body.
- **Heading order:** one `<h1>` page title, `<h2>` per main section, `<h3>`
  for subsections inside a section (`Model files`, `Recommended settings`, or
  section-specific headings such as Image sizes' `Selection criteria` /
  `Recommended sizes` / `Notes`).
- **Tables:** diffusion-model blocks use a row-label `Model files` table with
  `<th scope="row">`; column tables (Image sizes, Upscalers) start with a
  `<th scope="col">` header row. File names always go inside `<code>`.
- **External links** always carry `target="_blank" rel="noopener"` and a
  trailing `↗`, grouped in a `<ul class="links">` list under the model body.
- **Adding a diffusion model:** copy an existing `<details class="model">`
  block, keep the `model-name` / `model-tag` summary spans and the
  `Model files` → `Recommended settings` → links order.
- **Adding an upscaler:** copy an existing upscaler block instead — a single
  `Model files` column table (Model / Architecture / Best use case / Key
  strength–caveat), with no settings section and no links list.

## Route behaviour

`index.mjs` is the route module, registered by `createStaticRoutes` in
`static/index.mjs`. It serves `/comfyhelp` only — query string ignored,
trailing slashes normalized, any sub-path serves the same page. The HTML is
read from disk per request (no caching), so edits show up on a plain refresh
without restarting the server; a read failure answers 500.

## Verification

Manual: start `npm run ai-gateway`, open the LAN URL `/comfyhelp`, expand the
accordions and follow a few links. There is no test suite for ai-gateway.

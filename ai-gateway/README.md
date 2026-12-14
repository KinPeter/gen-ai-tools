LAN-facing HTTP server for the AI machines: a status page, image-upload UIs for the ComfyUI `input/` folders, and a ComfyUI help page.

## Run

```sh
npm run ai-gateway   # node ai-gateway/index.mjs
AIGW_PORT=5000 npm run ai-gateway
```

The server binds to `0.0.0.0` and logs the LAN URL at startup (the gateway runs
on the home AI server; other computers reach it over the LAN). No database, no
Vite build, no auth yet.

## Served

| Path                | What it serves                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`                 | Temporary status page (port, LAN URL, mounts)                                                                                                                                                                                                                                                                                                                                                                |
| `/my-image-uploads` | My Image Uploads UI — file list live from `/api/my-image-uploads/list`; clicking a file shows it in a preview column via `/api/my-image-uploads/image`; checkbox row selection + a centered `Delete` button that confirms in a dialog and POSTs to `/api/my-image-uploads/delete`; drop area that batches files — a pending list, then one upload per file with progress — to `/api/my-image-uploads/upload` |
| `/cy-image-uploads` | Cheyoon Image Uploads UI — the same page for `/api/cy-image-uploads/*`                                                                                                                                                                                                                                                                                                                                       |
| `/comfyhelp`        | ComfyUI Help — single self-contained static page: diffusion model info (base model / text encoder / VAE files + recommended sampling settings, external doc links), a curated image-sizes reference and an upscaler-models reference (2x/4x files with architecture, best use case and caveats). Native `<details>` accordions, all closed by default, no JavaScript                                         |
| `/assets/*`         | `ai-gateway/assets/` — favicons, manifest, plus the UI files both pages share: `image-uploads.css` (all styles) and `image-uploads.js` (`createImageUploadsUI({ apiBase, envVar })`, all behaviour)                                                                                                                                                                                                          |

Each Image Uploads page is its own `index.html` beside its own route module, and
the two are copies on purpose: styles and behaviour come from the shared files
under `/assets/`, so a page differs only in its title/heading and the two
bootstrap values it passes to `createImageUploadsUI` (its API mount and the
folder env var named in its load-error hint). See `AGENTS.md` → _Static routes_.

### API routes

Two image-upload mounts, built from the same shared code (`api/shared/`):

| Route                     | Env var                        | Folder                            |
| ------------------------- | ------------------------------ | --------------------------------- |
| `/api/my-image-uploads/*` | `AIGW_MY_IMAGE_UPLOADS_FOLDER` | the caller's own comfyui `input/` |
| `/api/cy-image-uploads/*` | `AIGW_CY_IMAGE_UPLOADS_FOLDER` | Cheyoon's comfyui `input/`        |

Each mount serves the same four endpoints:

- `GET <prefix>/list` — lists plain filenames in the configured folder (sorted alphabetically)
- `POST <prefix>/upload` — saves one uploaded file there (`multipart/form-data`, max 50 MB)
- `POST <prefix>/delete` — deletes files named in the JSON body (`{ "files": [...] }`)
- `GET <prefix>/image?filename=<name>` — serves one image (`.jpg`/`.jpeg`/`.png`/`.webp`) as a preview

Anything else answers 404.

TODOs:

- File upload: voice to mlx-audio, image to comfyui/stability matrix | ui + api
- Stability matrix / comfyui default output folder cleanup after each comfy batch
-

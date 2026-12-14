# Generative AI tools

A collection of tools for working with generative AI: batch image generation against ComfyUI, a local UI and API hub, a LAN-facing gateway for the AI machines, log storage and lookup, GPU pod management, and a set of AI-agent workflows that drive them from the terminal. Each module has its own README with the details.

## Modules

| Module                                   | What it is                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| [comfyui](./comfyui/README.md)           | Runs batch image generation from YAML input files against a local or remote ComfyUI. |
| [tools-hub](./tools-hub/README.md)       | Local Node HTTP server that serves the browser UIs and JSON API routes.              |
| [ai-gateway](./ai-gateway/README.md)     | LAN-facing server on the AI machine: image-upload UIs and a ComfyUI help page.       |
| [logging](./logging/README.md)           | Stores and queries ComfyUI generation logs in MongoDB.                               |
| [dist-browser](./dist-browser/README.md) | React app for browsing the generated images and their log entries.                   |
| [runpod](./runpod/README.md)             | Scripts to create, wait for, stop and terminate RunPod GPU pods.                     |

## Usage

Convenience commands for the everyday workflow are registered on your shell by sourcing `session.sh` — see [shell-scripts](./shell-scripts/README.md). All other available scripts and commands are listed in `package.json`.

## Agents and workflows

The agent definitions, commands and skills live in `.opencode/`.

- **Delivery** — `/deliver <requirement or file>` runs a requirement through implementation, independent review and review fixes, ending with QA evidence and a suggested commit message.
- **Tests** — `/tests <scope>` writes or updates tests, reviews them, and fixes test-side findings.

## Development

```sh
cp .env.example .env   # then fill in values
npm install
```

QA gates for every change: `npm run lint` and `npm run format:check`. Tests live in `test/`, mirroring the source tree — `npm run test` runs them, `npm run test:coverage` additionally enforces a 90% per-file line-coverage threshold on `comfyui/`, `runpod/`, `logging/` and `tools-hub/`.

Used: Node 24 (ES modules), Vitest with V8 coverage, Testing Library + jsdom + MSW, ESLint, Prettier, Vite + React, sharp, yaml, dotenv, MongoDB.

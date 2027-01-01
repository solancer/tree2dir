# tree2dir Web App

Interactive, browser-based companion for [`tree2dir`](https://github.com/solancer/tree2dir) built with **React**, **TypeScript**, and **Vite**. Runs 100% client-side and deploys directly to GitHub Pages.

![tree2dir Web App — Light Theme](docs/tree2dir-web-light.png)

## Features

- **Paste or Import ASCII Trees** — Supports Unicode (`├──`, `└──`, `│`), plain ASCII (`|--`, `+--`, `` `-- ``), indented outlines, local `.txt`/`.md` files, and **public GitHub Gists**.
- **Folder → ASCII Converter** — Pick a local folder (`webkitdirectory`) to generate a clean ASCII tree for READMEs or LLM prompts.
- **Live Validation & Diagnostics** — Flags duplicate paths, invalid filename characters, path traversal attempts, Windows reserved names, deep nesting, and empty directories.
- **Interactive Tree Explorer** — Expand/collapse folders, filter files, add files/folders, rename, delete, and attach optional starter content to any file.
- **10 Starter Project Templates** — React + Vite + TS, Next.js App Router, Node + Express API, Python FastAPI, Go Service, Rust CLI, Monorepo, Chrome Extension MV3, Docs Site, and the `tree2dir` README sample.
- **Multiple Export Options**
  - **Download `.zip`** archive generated completely in the browser via JSZip.
  - **Bash / macOS / Linux** (`mkdir -p` / `touch`), **PowerShell**, and **`npx tree2dir`** CLI scripts (copy or download).
  - Normalized **ASCII** and parsed **JSON AST** views.
  - **Shareable URL hash links** (`#tree=...`) to share a directory layout instantly.
- **Light & Dark Themes** — Responsive two-pane desktop layout and tabbed mobile layout.

## Screenshots

| Script Export (Bash / PowerShell / CLI) | Dark Theme |
| :---: | :---: |
| ![Script Export](docs/tree2dir-web-script.png) | ![Dark Theme](docs/tree2dir-web-dark.png) |

<p align="center">
  <img src="docs/tree2dir-web-mobile.png" alt="Mobile responsive view" width="260" />
</p>

## Local Development

```bash
cd web
npm install
npm run dev
```

## Testing & Production Build

```bash
cd web
npm test
npm run build
```

Built static assets are written to `web/dist/` using a relative base path (`base: './'`), so the site works cleanly on GitHub Pages under any repository or fork URL.

## GitHub Pages Deployment

The repository includes [`.github/workflows/pages.yml`](../.github/workflows/pages.yml):

1. Open **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. Push changes under `web/` to `main` (or trigger **Deploy Web App to GitHub Pages** manually from the **Actions** tab).

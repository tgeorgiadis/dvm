# DVM — Debug Video Monitor

Web app for working with **Sony BVM**-style service documentation: browse **board placements** and parts, log **capacitance (µF)** and **ESR** measurements against your gear, and view **PCB / assembly diagrams** with ref-des highlights.

---

## Features

- **Catalog** — Monitors, boards, and per-board component rows (ref des, Sony part numbers, nominal values, tolerance, DigiKey links where matched).
- **Measurements** — Signed-in users save readings per placement; optional **measurement sessions** (“My monitors” flow). **Soft-delete** removes a mistaken row without losing audit data.
- **Health hints** — Server-side heuristics for capacitance vs nominal/tolerance and ESR vs catalog limits (green / amber / red).
- **Board diagrams** — PA-board PNGs from the manual, sheet tabs, pan/zoom, and table actions to highlight a ref on the drawing.
- **DigiKey BOM export** — CSV from the current board’s order list.

---

## Tech stack

| Area | Technology |
|------|------------|
| **UI** | [React 19](https://react.dev/), [TanStack Router](https://tanstack.com/router) (file routes), [TanStack Start](https://tanstack.com/start), [Vite 7](https://vitejs.dev/) |
| **Data / API** | [Convex](https://convex.dev/) backend, [better-convex](https://github.com/get-convex/better-convex) (CRPC, ORM-style schema) |
| **Auth** | [Better Auth](https://www.better-auth.com/) via [`@convex-dev/better-auth`](https://convex.dev/components/better-auth) |
| **Client data** | [TanStack Query](https://tanstack.com/query) + generated Convex query/mutation clients |
| **Validation** | [Zod](https://zod.dev/) |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/vite`) |
| **Icons** | [Lucide React](https://lucide.dev/) |
| **Tests** | [Vitest](https://vitest.dev/) |

---

## Prerequisites

- [Bun](https://bun.sh/) or Node 20+ (project uses Bun in examples; `npm`/`pnpm` work if you adjust commands).
- A [Convex](https://dashboard.convex.dev/) project (CLI logs in and links the deployment).

---

## Setup

```bash
bun install
```

Create a **`.env`** (or Convex-linked env) with whatever your Convex + Better Auth integration expects — see Convex dashboard and `convex/functions/auth.config.ts` / `src/lib/convex/` for OAuth URLs and secrets. **Do not commit secrets** (`.env` is gitignored).

Generate server bindings after schema or API changes:

```bash
bun run codegen
```

Run the Convex dev deployment (database + functions):

```bash
bun run convex:dev
```

In another terminal, run the web app:

```bash
bun run dev
```

App default URL: **http://localhost:3000**.

---

## Scripts

| Script | Purpose |
|--------|---------|
| `bun run dev` | Vite dev server (port 3000) |
| `bun run build` / `bun run preview` | Production build / preview |
| `bun run test` | Vitest |
| `bun run convex:dev` | Convex dev sync |
| `bun run codegen` | better-convex codegen + server import patch |
| `bun run extract-d24-components` | Python: extract §9 components from manual PDF (needs `.venv-pdf`) |
| `bun run extract-pa-diagram-hotspots` | Python: regenerate PA board diagram hotspot data |
| `bun run extract-pdf-page-image` | Python: helper to rasterize a PDF page |

---

## Repository layout (high level)

| Path | Contents |
|------|----------|
| `src/routes/` | File-based routes (boards, monitors, components, auth) |
| `src/components/` | UI: board table, diagram panel, placement logs, layout |
| `convex/functions/` | Queries/mutations: catalog, measurements, auth wiring |
| `convex/lib/` | Shared server helpers (health, DigiKey, supplier refs) |
| `public/diagrams/` | Static board diagram assets |
| `manuals/` | Reference PDF (large; consider Git LFS if the repo grows) |
| `scripts/` | Python tooling for PDFs and codegen helpers |

---

## Documentation links

- [Convex Docs](https://docs.convex.dev/)
- [TanStack Start](https://tanstack.com/start)
- [TanStack Router](https://tanstack.com/router)
- [Better Auth](https://www.better-auth.com/docs)
- [Tailwind CSS v4](https://tailwindcss.com/docs)

---

## License

No `LICENSE` file is included yet; add one when you publish or redistribute the project.

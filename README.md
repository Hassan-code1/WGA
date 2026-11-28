# wvmodule — Rectangular Waveguide Propagation & RF Lab

**wvmodule** is a standalone, CST-inspired RF and microwave engineering web application for air-filled rectangular metallic waveguides ($\varepsilon_r = 1, \mu_r = 1$). Built with Next.js 15 App Router, TypeScript, Tailwind CSS v4, HTML5 Canvas, Recharts, and custom SVG visualizations, it unifies modal electromagnetics, explicit $O(N \log N)$ / $O(\log N)$ data-structure engines, 3D/2D field visualization, and 2-port RF network analysis in a single interactive workbench.

---

## Key Features

- **Waveguide Mode Solver (`GeometryDock.tsx`, `InputForm.tsx`, `physics.ts`, `analyzer.ts`):**
  - Quick presets for **WR-90 (X-Band)**, **WR-137 (C-Band)**, and **WR-62 (Ku-Band, $a = 2b$)** plus custom geometry ($a$, $b$), operating frequency $f$, and sweep bounds ($m_{\max}, n_{\max}$ up to $50 \times 50 \Rightarrow 5{,}100$ modes).
  - Live single-mode bandwidth $[f_{c1}, f_{c2}]$ and operating-regime classification (`Single-Mode`, `Below Cutoff`, `Overmoded`, or `Degenerate Dominant`).
  - Computes cutoff frequency $f_c$, phase constant $\beta$, phase/group velocities ($v_p$, $v_g$), wave impedance ($Z_{\text{TE}}$, $Z_{\text{TM}}$), and tie-safe velocity extremes.
- **Custom Merge Sort & Binary Search Filter Engine (`algorithms.ts`, `filtering.ts`, `SearchFilterPanel.tsx`):**
  - Explicit top-down stable **Merge Sort** ($O(N \log N)$) sorting `TEmn` before `TMmn` on equal cutoffs with live runtime (`ms`) and comparison telemetry (`ComplexitySection.tsx`), plus single-pass $O(N)$ degenerate mode clustering ($\varepsilon = 10^{-4}\text{ GHz}$).
  - Composable AND filter pipeline (`filterModesPipeline`) chaining Binary Search frequency/range queries (`findModesBelowFrequency`, `findModesInRange`, $O(\log N + k)$) with linear prefix lookup (`searchModesByPrefix`).
- **CST-Themed Light / Dark UI & Print Report (`ThemeProvider.tsx`, `BrandLogo.tsx`, `PrintGeometrySummary.tsx`, `OnboardingTour.tsx`):**
  - FOUC-free **Light ("CST Studio Suite")** and **Dark ("Dark CAD")** theme switching synchronized across charts, canvases, and SVG plots.
  - Unified Light-mode `@media print` A4 engineering report (`wvmodule — Waveguide Analysis Report`), RFC-4180 formula-safe CSV export (`csv.ts`), and a **7-step tab-aware interactive onboarding tour**.
- **Interactive 3D/2D Maxwell Field Visualizer (`fields.ts`, `FieldPatternViewer.tsx`):**
  - Interactive **3D Block (CST View)** with CST Jet colormap, orbit rotation, zoom, and traveling-wave phase animation, alongside **2D XY Cross-Section**, **XZ Top**, and **YZ Side** slices.
  - Toggleable E-field / H-field vectors, intensity heatmap, out-of-plane `⊙`/`⊗` glyphs, and a "How to Identify This Mode" guide.
- **S-Parameters, VSWR & Smith Chart RF Lab (`rfNetwork.ts`, `RfNetworkLab.tsx`, `SmithChart.tsx`):**
  - 120-point 2-port ABCD frequency sweep over $[0.5 f_c, 2.0 f_c]$ computing $S_{11}$/$S_{21}$ (**dB / Linear** scale toggle), $Z_{\text{in}}$, $\Gamma_{\text{in}}$, and VSWR with a `2.0` threshold reference line.
  - Configurable waveguide length $L$, port impedance $Z_0$ (`Auto @ f` or custom), load presets (`Matched`, `2:1 Mismatch`, `Inductive Load`, or custom $R_L + jX_L$), and an interactive custom SVG **Smith Chart** with live $z = r + jx$ hover readouts.

---

## Performance & Security Highlights

- **Lazy-Loaded Heavy Panels & Client LRU Cache (`app/page.tsx`, `RfNetworkLab.tsx`):** `SpectrumChart`, `FieldPatternViewer`, `RfNetworkLab`, `OnboardingTour`, and `SmithChart` are dynamically imported (`next/dynamic` with `ssr: false` and skeleton loaders), paired with a 32-entry client LRU `analysisCache`.
- **Stateless API Hardening (`app/api/analyze/route.ts`):** Enforces strict `application/json` `Content-Type` checks (`415`), a `4,096`-byte (4 KB) streaming body-size limit (`413`), sliding-window per-IP rate limiting (`60 req/min`, `429` with `Retry-After`, bounded `10,000`-IP eviction), `405 Method Not Allowed` for non-POST methods, and `zod` schema validation (`400`).
- **Security Headers & Numerical Safety (`next.config.ts`, `lib/waveguide/`):** Ships `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`; neutralizes CSV formula injection (`csv.ts`); and clamps S-parameter dB floors (`-60 dB`), VSWR (`20`), and exact-cutoff limits so `NaN`/`Infinity` are never emitted.
- **Zero Secret Keys Required:** All physics, DSA, field sampling, and RF network math execute locally with zero external API keys or databases.

---

## Local Setup & Verification

### Prerequisites

- **Node.js 20+** (Node **22 LTS** recommended — see `.nvmrc` / `.node-version`)
- **npm 10+**

### Install & Run

```bash
cd WGA
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. On initial load, **wvmodule** automatically sweeps **WR-90 (X-Band)** (`a = 22.86 mm`, `b = 10.16 mm`, `f = 10 GHz`, `m_max = 2`, `n_max = 2`).

> **Windows PowerShell users:** If `npm` is blocked by execution policy, use `npm.cmd` / `npx.cmd` (for example, `npm.cmd install` and `npm.cmd run dev`).

### Quality & Test Commands

```bash
npx tsc --noEmit   # TypeScript strict type check
npm run lint       # ESLint check
npx vitest run     # Run Vitest test suite (also via: npm run test)
npm run build      # Build production bundle with Turbopack
```

---

## Deploy on Vercel

The Next.js application resides in the `WGA/` subdirectory:

1. Import this repository into [Vercel](https://vercel.com/new) and set **Root Directory** to `WGA`.
2. Keep the **Next.js** framework preset (`npm run build`) and **Node.js 22.x**.
3. Optionally set `NEXT_PUBLIC_SITE_URL` (for example, `https://wvmodule.vercel.app`) for canonical OpenGraph metadata; **no secret environment variables are required**.
4. Deploy — `POST /api/analyze` runs on Vercel's Node.js Serverless runtime (`export const runtime = "nodejs";`).

---

## Project Structure

```text
WGA/
├── app/
│   ├── api/analyze/route.ts          # POST /api/analyze (Node.js runtime, rate/size guards, Zod)
│   ├── globals.css                   # Light/Dark CSS tokens, dot-grid canvas, @media print rules
│   ├── layout.tsx                    # Metadata/SEO/OG, fonts, FOUC-free theme init
│   └── page.tsx                      # 4-stage workbench orchestrator, dynamic imports, LRU cache
├── components/
│   ├── BrandLogo.tsx                 # /logoWvmodule.svg brand mark + CST geometric SVG fallback
│   ├── ComplexitySection.tsx         # Collapsible Big-O breakdown + live Merge Sort telemetry
│   ├── FieldPatternViewer.tsx        # Stage 3 interactive 3D Block & 2D XY/XZ/YZ field canvas
│   ├── GeometryDock.tsx              # Persistent geometry sidebar + live single-mode bandwidth strip
│   ├── InputForm.tsx                 # Geometry & sweep bounds form with validation + a < b advisory
│   ├── ModesTable.tsx                # Sorted mode table, View Fields jump, copy, CSV, print trigger
│   ├── OnboardingTour.tsx            # 7-step tab-aware keyboard-accessible spotlight tour
│   ├── PrintGeometrySummary.tsx      # Print-only wvmodule report header & geometry summary
│   ├── RfNetworkLab.tsx              # Stage 4 2-port VNA sweep controls, S11/S21 & VSWR charts
│   ├── SearchFilterPanel.tsx         # Composable prefix & binary-search filter controls
│   ├── SmithChart.tsx                # Stage 4 custom theme-aware SVG Smith Chart + hover readout
│   ├── SpectrumChart.tsx             # Stage 1 Recharts cutoff spectrum with 40-bar pagination
│   ├── SummaryCards.tsx              # Stage 1 KPI cards: dominant mode, propagating count, vp/vg
│   ├── ThemeProvider.tsx             # Light ("CST Studio Suite") / Dark ("Dark CAD") theme toggle
│   ├── TopModesAndDegenerates.tsx    # First 5 modes in ascending fc & degenerate mode clusters
│   ├── WorkbenchHeader.tsx           # Sticky header: BrandLogo, presets, Tour, Print, GitHub, Theme
│   └── WorkflowTabs.tsx              # Accessible 4-stage workflow tablist with keyboard navigation
├── lib/waveguide/
│   ├── algorithms.ts                 # Custom Merge Sort, degeneracy detector, linear/prefix/binary searches
│   ├── analyzer.ts                   # Orchestrates physics + DSA + tie-safe extreme extraction
│   ├── constants.ts                  # C_LIGHT, ETA_0, DEGENERACY_EPSILON, WR-90/137/62 presets
│   ├── csv.ts                        # RFC-4180 CSV builder with formula-injection neutralization
│   ├── fields.ts                     # Closed-form TE/TM Maxwell fields, 3D & 2D XY/XZ/YZ samplers
│   ├── filtering.ts                  # Composable AND filter pipeline for SearchFilterPanel
│   ├── physics.ts                    # Mode generation, cutoff frequency, beta, vp, vg, impedance
│   ├── rfNetwork.ts                  # Complex math, 2-port ABCD -> S-params, VSWR, 120-point sweep
│   ├── types.ts                      # Shared TypeScript contracts
│   └── workflow.ts                   # 4-stage workflow metadata & single-mode bandwidth calculator
├── public/
│   └── logoWvmodule.svg              # Primary wvmodule vector logo
├── __tests__/
│   └── waveguide.test.ts             # Vitest suites covering physics, DSA, API, CSV, 3D/2D fields, RF network
├── docs/                             # Architecture, API, physics/DSA, features, security, setup docs
├── .env.example                      # Optional NEXT_PUBLIC_SITE_URL documentation
├── .nvmrc / .node-version            # Recommended Node.js version (22)
└── package.json                      # wvmodule metadata, scripts, and dependencies
```

---

## Documentation Index

- [docs/FEATURES.md](./docs/FEATURES.md) — Complete **wvmodule** feature catalog across all 4 workbench stages
- [docs/LOCAL_SETUP.md](./docs/LOCAL_SETUP.md) — Step-by-step local setup, Windows/macOS/Linux notes, and troubleshooting
- [docs/HOW_IT_WORKS.md](./docs/HOW_IT_WORKS.md) — Physics model, custom DSA routines, and UI architecture
- [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) — `POST /api/analyze` contract, validation constraints, rate/size limits, and examples
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Tech stack, directory map, lazy loading, print report, and data contracts
- [docs/PHYSICS_AND_DSA_RULES.md](./docs/PHYSICS_AND_DSA_RULES.md) — Core EM equations, field formulas, RF network model, and benchmarks
- [docs/SECURITY_AND_QUALITY_GATES.md](./docs/SECURITY_AND_QUALITY_GATES.md) — Security headers, rate/size guards, numerical clamping, and release checks

---

## Connect

Built by **Hassan Khan** — explore more projects or get in touch on [GitHub](https://github.com/Hassan-code1).

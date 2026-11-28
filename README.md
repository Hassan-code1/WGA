# Rectangular Waveguide Propagation Analyzer (WGA)

An interactive RF/microwave engineering instrument and Data Structures & Algorithms (DSA) workbench built for **ECT 307**. It models air-filled rectangular metallic waveguides ($\varepsilon_r = 1, \mu_r = 1$), computes valid $\text{TE}_{mn}$ and $\text{TM}_{mn}$ modes, sorts them by cutoff frequency using a custom Merge Sort, detects degenerate mode clusters, calculates propagation characteristics, and provides binary-search filtering, spectral visualization, CSV export, and print-ready datasheet reports.

---

## What It Does

Given a rectangular waveguide's inner cross-section dimensions ($a, b$ in mm), an operating frequency ($f$ in GHz), and mode index bounds ($m_{\max}, n_{\max}$), the analyzer:

1. **Generates all valid TE and TM modes** for $0 \le m \le m_{\max}$ and $0 \le n \le n_{\max}$ (skipping $(0,0)$, allowing $\text{TE}_{mn}$ for all other pairs, and restricting $\text{TM}_{mn}$ to $m \ge 1, n \ge 1$).
2. **Sorts modes by cutoff frequency ($f_c$)** using a custom stable **Merge Sort** ($O(N \log N)$ time, $O(N)$ space) that tracks exact comparison counts and sort duration in milliseconds.
3. **Detects degenerate mode clusters** (such as $\text{TE}_{11}/\text{TM}_{11}$ or $\text{TE}_{20}/\text{TE}_{01}$ when $a = 2b$) in a single $O(N)$ linear pass within a $10^{-4}\text{ GHz}$ tolerance.
4. **Classifies propagation & dispersion** at operating frequency $f$:
   - **Propagating ($f > f_c$):** computes phase constant $\beta$, phase velocity $v_p$, group velocity $v_g$, and wave impedance ($Z_{\text{TE}}$ or $Z_{\text{TM}}$).
   - **Evanescent ($f \le f_c$):** sets $\beta, v_p, v_g, Z$ cleanly to `null` (displayed as `—`).
5. **Provides interactive exploration & reporting**:
   - Quick presets for **WR-90 (X-Band)**, **WR-137 (C-Band)**, and **WR-62 (Ku-Band, $a = 2b$)**.
   - Live client-side filtering via custom **Linear Prefix Scan** and **Binary Search** (`fc < f` and `[f_low, f_high]`).
   - Interactive cutoff spectrum bar chart (`recharts`) with 40-mode pagination and operating frequency reference line.
   - RFC-4180 formula-safe CSV export, one-click row/metric clipboard copy, Light ("Datasheet") / Dark ("VNA Dark") theme switcher, print-friendly A4 report layout, and a 5-step onboarding tour.

---

## Run Locally

### Prerequisites

- **Node.js 20+** (Node **22 LTS** recommended — see `.nvmrc` / `.node-version`)
- **npm 10+** (bundled with Node.js)
- **No `.env` file, API key, or database required** — all computation runs locally in Node.js and your browser. (Google Fonts `IBM Plex Sans` and `JetBrains Mono` are fetched via `next/font/google` during build/dev.)

### 1. Install dependencies & start the dev server

```bash
cd WGA
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. On initial load, the dashboard automatically sweeps the **WR-90 (X-Band)** preset (`a = 22.86 mm`, `b = 10.16 mm`, `f = 10 GHz`, `m_max = 2`, `n_max = 2`).

> **Windows PowerShell users:** If `npm` fails with a `PSSecurityException` (`npm.ps1 cannot be loaded`), run `npm.cmd` and `npx.cmd` instead (e.g., `npm.cmd install` and `npm.cmd run dev`), or use Command Prompt / Git Bash.

### 2. Run tests and quality checks

```bash
npm run test       # Run Vitest unit & API integration tests (19 tests)
npm run typecheck  # Run TypeScript strict type checking (tsc --noEmit)
npm run lint       # Run ESLint
npm run build      # Build production bundle
```

### 3. Run the production server locally

```bash
npm run build
npm run start
```

For port overrides, troubleshooting, and curl/PowerShell API testing examples, see [docs/LOCAL_SETUP.md](./docs/LOCAL_SETUP.md).

---

## How It Works (High-Level)

```text
Browser UI (app/page.tsx)
  │
  ├─► POST /api/analyze (app/api/analyze/route.ts)
  │     ├── Content-Type & 16 KB body size guards
  │     ├── Zod validation (a_mm, b_mm, f_GHz in (0, 10000]; m_max, n_max in [0, 50])
  │     └── analyzeWaveguide() (lib/waveguide/analyzer.ts)
  │           ├── generateModes()        → TE/TM mode generation & EM equations (physics.ts)
  │           ├── mergeSort()            → Custom O(N log N) stable sort + metrics (algorithms.ts)
  │           ├── findDegenerateModes()  → Single O(N) pass with ε = 1e-4 GHz (algorithms.ts)
  │           └── Extreme extraction     → Highest vp & lowest vg ties across propagating modes
  │
  └─◄ JSON AnalysisResult
        ├── SummaryCards & TopModesAndDegenerates
        ├── SpectrumChart (Recharts bar chart, 40 modes/page)
        ├── SearchFilterPanel → filterModesPipeline() using Binary Search & Linear Scan
        ├── ModesTable        → Safe CSV export (csv.ts), clipboard copy, print report
        └── ComplexitySection → Live Merge Sort comparisons & runtime ms
```

For the full mathematical derivations, algorithm walkthroughs, and component details, read [docs/HOW_IT_WORKS.md](./docs/HOW_IT_WORKS.md).

---

## Project Structure

```text
WGA/
├── app/
│   ├── api/analyze/route.ts       # POST /api/analyze endpoint (Node.js runtime, Zod + DoS guards)
│   ├── globals.css                # Light/Dark CSS tokens, dot-grid background, @media print rules
│   ├── layout.tsx                 # Fonts (IBM Plex Sans, JetBrains Mono) & FOUC-free theme init
│   └── page.tsx                   # Main interactive analyzer dashboard
├── components/
│   ├── ComplexitySection.tsx      # Collapsible Big-O breakdown + live Merge Sort metrics
│   ├── InputForm.tsx              # Geometry & sweep bounds form with validation + a < b advisory
│   ├── ModesTable.tsx             # Sorted mode table, copy row, CSV download, print trigger
│   ├── OnboardingTour.tsx         # 5-step keyboard-accessible spotlight tour
│   ├── SearchFilterPanel.tsx      # Composable Task D search & binary-search filter controls
│   ├── SpectrumChart.tsx          # Theme-aware Recharts cutoff spectrum with pagination
│   ├── SummaryCards.tsx           # KPI cards: dominant mode, propagating count, vp/vg extremes
│   ├── ThemeProvider.tsx          # Light ("Datasheet") / Dark ("VNA Dark") context + toggle
│   └── TopModesAndDegenerates.tsx # First 5 modes in ascending fc & degenerate mode clusters
├── lib/waveguide/
│   ├── algorithms.ts              # Custom Merge Sort, degeneracy detector, linear & binary searches
│   ├── analyzer.ts                # Orchestrates physics + DSA + tie-safe extreme extraction
│   ├── constants.ts               # C_LIGHT, ETA_0, DEGENERACY_EPSILON, WR-90/137/62 presets
│   ├── csv.ts                     # RFC-4180 CSV builder with formula-injection neutralization
│   ├── filtering.ts               # Composable AND filter pipeline for SearchFilterPanel
│   ├── physics.ts                 # Mode generation, cutoff frequency, beta, vp, vg, impedance
│   └── types.ts                   # Shared TypeScript contracts
├── __tests__/
│   └── waveguide.test.ts          # 19 Vitest suites covering physics, DSA, API, and CSV safety
├── docs/                          # Detailed technical & setup documentation
├── .env.example                   # Notes that zero env vars are required
├── .nvmrc / .node-version         # Recommended Node.js version (22)
└── package.json                   # Scripts and dependencies
```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js 15 dev server with Turbopack on `http://localhost:3000` |
| `npm run build` | Build production application with Turbopack |
| `npm run start` | Start production Next.js server after building |
| `npm run test` | Run all Vitest tests once (`vitest run`) |
| `npm run lint` | Run ESLint (`eslint`) |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |

---

## Documentation Index

- [docs/LOCAL_SETUP.md](./docs/LOCAL_SETUP.md) — Step-by-step local setup, Windows/macOS/Linux notes, and troubleshooting
- [docs/HOW_IT_WORKS.md](./docs/HOW_IT_WORKS.md) — Complete guide to the physics model, custom DSA routines, and UI architecture
- [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) — `POST /api/analyze` contract, validation constraints, and examples
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Tech stack, directory map, and TypeScript data contracts
- [docs/PHYSICS_AND_DSA_RULES.md](./docs/PHYSICS_AND_DSA_RULES.md) — Core EM equations, forbidden built-in array methods, and ground-truth benchmarks
- [docs/SECURITY_AND_QUALITY_GATES.MD](./docs/SECURITY_AND_QUALITY_GATES.MD) — Validation, DoS protection, CSV hardening, and quality gates
- [docs/RUBRIC_CHECKLIST.MD](./docs/RUBRIC_CHECKLIST.MD) — ECT 307 assignment task checklist

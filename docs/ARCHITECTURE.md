# Architecture & Contracts — wvmodule

## Tech Stack
- **Framework:** Next.js 15 (App Router, `--no-src-dir`, TypeScript strict mode, Turbopack dev/build)
- **Styling & Icons:** Tailwind CSS v4 + `lucide-react`
- **Charts & Visualizations:** `recharts` (Cutoff Spectrum, S-Parameters, VSWR), HTML5 Canvas (3D Block & 2D E/H Field Patterns), Custom SVG (Smith Chart)
- **Validation:** `zod`
- **Testing:** `vitest` (`__tests__/waveguide.test.ts`)
- **Deployment Target:** Vercel (Node.js runtime for API routes, root directory `WGA`, zero secret env vars required)

## Directory Structure (`WGA/`)
- `app/layout.tsx` — Root layout, `metadataBase`, SEO/OpenGraph/Twitter tags, `IBM Plex Sans` & `JetBrains Mono` font loading, FOUC-free theme bootstrap (`waveguide_theme_v1`)
- `app/page.tsx` — Main 4-stage interactive workbench orchestrator, `next/dynamic` lazy loading (`SpectrumChart`, `FieldPatternViewer`, `RfNetworkLab`, `OnboardingTour`) with skeleton fallbacks, 32-entry LRU `analysisCache`, preset handling, tour target switching, and footer credit
- `app/globals.css` — Light ("CST Studio Suite") / Dark ("Dark CAD") CSS tokens, dot-grid canvas, reduced-motion rules, unified `@media print` report layout
- `app/api/analyze/route.ts` — `POST /api/analyze` (`export const runtime = "nodejs";`, sliding-window per-IP rate limiting, strict `application/json` `Content-Type` guard, 4 KB streaming body-size cap, `405` on non-POST, Zod validation)
- `lib/waveguide/types.ts` — Shared TypeScript interfaces (`WaveguideInput`, `ModeRecord`, `DegenerateGroup`, `AnalysisResult`, `WaveguidePreset`)
- `lib/waveguide/constants.ts` — Physical constants (`C_LIGHT`, `ETA_0`, `DEGENERACY_EPSILON`) & `WAVEGUIDE_PRESETS` (`WR-90`, `WR-137`, `WR-62`)
- `lib/waveguide/physics.ts` — Mode generation (`generateModes`, `formatModeId`), cutoff frequency (`calculateCutoffFrequencyGHz`), and EM propagation equations (`computeModeRecord`)
- `lib/waveguide/algorithms.ts` — Custom `mergeSort`, `findDegenerateModes`, `searchByModeName`, `searchModesByPrefix`, `lowerBoundFc`, `upperBoundFc`, `findModesBelowFrequency`, `findModesInRange`
- `lib/waveguide/analyzer.ts` — `analyzeWaveguide` orchestrator combining physics, Merge Sort, degeneracy clustering, and tie-safe velocity extremes
- `lib/waveguide/filtering.ts` — `filterModesPipeline` composable AND filter pipeline powered by custom DSA searches
- `lib/waveguide/csv.ts` — `sanitizeCsvCell` and `buildModesCsv` RFC-4180 formula-safe CSV export helper
- `lib/waveguide/fields.ts` — Closed-form Maxwell field point evaluator (`evaluateModeFieldPoint`), 3D CST block evaluator (`createWaveguide3DContext`, `evaluateWaveguide3DPoint`, `cstJetColor`), and `XY`/`XZ`/`YZ` grid samplers (`sampleXYCrossSection`, `sampleXZTopView`, `sampleYZSideView`, `buildModeIdentificationGuide`)
- `lib/waveguide/rfNetwork.ts` — Zero-dependency `Complex` math, 2-port ABCD $\rightarrow$ S-parameter evaluator (`evaluateRfNetworkPoint`), `resolveDefaultZ0`, `magnitudeToDb`, and 120-point `computeRfNetworkSweep`
- `lib/waveguide/workflow.ts` — `WORKFLOW_STEPS` metadata and `computeSingleModeBandwidth` operating-regime analyzer
- `components/BrandLogo.tsx` — Renders `/logoWvmodule.svg` with an inline geometric waveguide-aperture SVG fallback (`#0F4C75` / `#CC1F1F`)
- `components/WorkbenchHeader.tsx` — Sticky top bar with `BrandLogo` + `wvmodule`, `WR-90`/`WR-137`/`WR-62` preset pills, `? Tour`, `Print Report`, GitHub Connect link, and `ThemeToggle`
- `components/GeometryDock.tsx` — Persistent left sidebar (`lg:w-80`) / collapsible mobile drawer pairing `InputForm` with the Live Design Status & Single-Mode Bandwidth strip
- `components/InputForm.tsx` — Geometry (`a_mm`, `b_mm`), frequency (`f_GHz`), and mode bounds (`m_max`, `n_max`) form with client validation and `a < b` advisory
- `components/WorkflowTabs.tsx` — Accessible 4-stage `tablist` with roving `tabIndex` and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation
- `components/SummaryCards.tsx` — Stage 1 KPI cards: dominant mode, propagating count, highest $v_p$, lowest $v_g$, and clipboard copy
- `components/SpectrumChart.tsx` — Stage 1 theme-aware Recharts cutoff spectrum bar chart with 40-bar pagination and operating frequency reference line (lazy-loaded)
- `components/TopModesAndDegenerates.tsx` — Stage 1 first 5 modes in ascending $f_c$ and degenerate mode clusters
- `components/SearchFilterPanel.tsx` — Stage 2 composable DSA search & binary-search cutoff filter controls with active pills and match badge
- `components/ModesTable.tsx` — Stage 2 sorted mode table with per-row clipboard copy, "View Fields" Stage 3 jump, safe CSV export, and print trigger
- `components/ComplexitySection.tsx` — Stage 2 collapsible Big-O breakdown paired with live Merge Sort runtime (`ms`) and comparison telemetry
- `components/FieldPatternViewer.tsx` — Stage 3 procedural HiDPI HTML5 Canvas E/H field visualizer (`3D Block` + `XY`, `XZ`, `YZ` planes, vector/heatmap toggles, mode-ID guide; lazy-loaded)
- `components/RfNetworkLab.tsx` — Stage 4 2-port VNA sweep workbench: mode/length/$Z_0$/load controls, dB & Linear $S_{11}/S_{21}$ chart, VSWR chart with `2.0` threshold, and lazy-loaded `SmithChart` container
- `components/SmithChart.tsx` — Stage 4 custom theme-aware SVG Smith Chart plotting $\Gamma_{\text{in}}(f)$ locus, operating-frequency marker, and interactive hover $z = r + jx$ readout
- `components/PrintGeometrySummary.tsx` — Print-only `wvmodule — Waveguide Analysis Report` header, geometry & single-mode bandwidth summary card
- `components/ThemeProvider.tsx` — Light ("CST Studio Suite") / Dark ("Dark CAD") React context, DOM class synchronization, and `ThemeToggle`
- `components/OnboardingTour.tsx` — 7-step tab-aware spotlight tour (`waveguide_tour_completed_v2`) with keyboard navigation and focus trapping (lazy-loaded)
- `public/logoWvmodule.svg` — Primary `wvmodule` vector brand asset
- `__tests__/waveguide.test.ts` — Vitest suites covering physics, presets, custom DSA, API route guards & rate limiting, CSV safety, 3D/2D field engine, and RF network passivity
- `docs/` — `API_REFERENCE.md`, `ARCHITECTURE.md`, `FEATURES.md`, `HOW_IT_WORKS.md`, `LOCAL_SETUP.md`, `PHYSICS_AND_DSA_RULES.md`, `SECURITY_AND_QUALITY_GATES.md`

## 4-Stage Workbench Architecture & Lazy Loading
The UI in `app/page.tsx` is organized as a persistent instrument dock paired with a 4-stage progressive workspace. Heavy client-only visualization modules (`SpectrumChart`, `FieldPatternViewer`, `RfNetworkLab`, `OnboardingTour`, and `SmithChart` inside `RfNetworkLab`) are split into separate client chunks via `next/dynamic(..., { ssr: false })` with matching layout skeletons, keeping initial bundle hydration fast. Repeat geometry sweeps hit an in-memory 32-entry LRU `analysisCache`.

1. **Persistent Geometry Control Dock (`components/GeometryDock.tsx` + `components/InputForm.tsx`)**
   - Always accessible on the left (`lg:sticky lg:top-[76px] lg:w-80`) on desktop and as an expandable summary drawer on mobile (`lg:hidden`).
   - Displays the **Live Design Status** strip computed by `computeSingleModeBandwidth` (`lib/waveguide/workflow.ts`), reporting the dominant mode, single-mode window $[f_{c1}, f_{c2}]$, usable bandwidth, propagating ratio, and operating regime (`Single-Mode`, `Below Cutoff`, `Overmoded`, or `Degenerate Dominant`).
2. **Stage 01 — Overview & Spectrum (`activeStep === "overview"`, Cutoff Spectrum)**
   - Renders `SummaryCards`, lazy-loaded `SpectrumChart`, and `TopModesAndDegenerates` for immediate modal classification and spectral inspection.
3. **Stage 02 — Mode Explorer & DSA (`activeStep === "explorer"`, Mode Explorer)**
   - Renders `SearchFilterPanel`, `ModesTable`, and `ComplexitySection`. Each row in `ModesTable` includes a **View Fields** action (`onViewFields`) that selects that mode and switches directly to Stage 03.
4. **Stage 03 — Field Patterns (`activeStep === "field-patterns"`, Mode ID Lab)**
   - Conditionally mounts `FieldPatternViewer` to sample and render analytical $\text{TE}_{mn}$ / $\text{TM}_{mn}$ electric and magnetic fields in `3D Block (CST View)` and across `XY` cross-section, `XZ` top, and `YZ` side planes.
5. **Stage 04 — RF Network Lab (`activeStep === "rf-network"`, S-Params, VSWR, Smith)**
   - Conditionally mounts `RfNetworkLab` and `SmithChart` to sweep a lossless waveguide section of length $L$ across $[0.5 f_c, 2.0 f_c]$ against configurable $Z_0$ and complex load $Z_L = R_L + jX_L$.

## Unified `@media print` Engineering Report Layout
Defined in `app/globals.css` and wired in `app/page.tsx`:
- **Forced Light Datasheet Palette:** Even when Dark CAD mode is active, `@media print` overrides `:root` and `html.dark` tokens to `#ffffff` surfaces and `#1a202c` ink on `A4 portrait` (`12mm` margins).
- **Combined Report Composition:** Interactive chrome (`GeometryDock`, `WorkflowTabs`, `SearchFilterPanel`, `FieldPatternViewer`, `RfNetworkLab`, buttons, footer, and `OnboardingTour`) carries `.no-print` and is hidden. `WorkbenchHeader` and `PrintGeometrySummary` (`hidden print:block`, with `BrandLogo` and *wvmodule — Waveguide Analysis Report* heading) appear at the top, followed by **both** `#panel-overview` and `#panel-explorer` (`hidden print:block`), while `.print-expand` unrolls scrollable containers and `.print-break-avoid` / `tr { break-inside: avoid }` prevent mid-card or mid-row page splits.

## Core Data Contracts (`lib/waveguide/types.ts`, `fields.ts`, `rfNetwork.ts`, `workflow.ts`)
- `ModeType = "TE" | "TM"`
- `PropagationStatus = "Propagating" | "Evanescent"`
- `WaveguideInput`: `{ a_mm: number; b_mm: number; f_GHz: number; m_max: number; n_max: number }`
- `ModeRecord`: `{ id: string; type: ModeType; m: number; n: number; fc_GHz: number; status: PropagationStatus; beta: number | null; vp: number | null; vg: number | null; impedance: number | null }`
- `DegenerateGroup`: `{ fc_GHz: number; modes: string[] }`
- `AnalysisResult`: `{ input, modes, totalModes, teCount, tmCount, dominantMode, firstFiveModes, degenerateGroups, propagatingCount, highestVpModes, lowestVgModes, metrics: { sortAlgorithm: "Merge Sort", sortTimeMs: number, comparisons: number } }`
- `FieldGridResult` (`fields.ts`): `{ plane: "xy" | "xz" | "yz"; cols, rows, width_m, height_m, lambdaG_m, alpha_Npm, isEvanescent, samples: FieldSample[] }`
- `RfNetworkSweepResult` (`rfNetwork.ts`): `{ modeId, modeType, fc_GHz, operatingFreqGHz, length_mm, z0_ohm, zL: Complex, points: RfSweepPoint[], operatingPoint: RfSweepPoint }`
- `SingleModeBandwidthInfo` (`workflow.ts`): `{ fc1, fc2, bandwidthGHz, regime, regimeLabel }`

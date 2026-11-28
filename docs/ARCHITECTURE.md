# Architecture & Contracts — Rectangular Waveguide Propagation Analyzer (ECT 307)

## Tech Stack
- **Framework:** Next.js 15 (App Router, `--no-src-dir`, TypeScript strict mode)
- **Styling & Icons:** Tailwind CSS + `lucide-react`
- **Charts:** `recharts`
- **Validation:** `zod`
- **Testing:** `vitest`
- **Deployment Target:** Vercel (Node.js runtime for API routes)

## Directory Structure
- `app/layout.tsx`, `app/page.tsx`, `app/globals.css`
- `app/api/analyze/route.ts` — `POST /api/analyze` (`export const runtime = "nodejs";`)
- `lib/waveguide/types.ts` — Shared TypeScript interfaces
- `lib/waveguide/constants.ts` — Physical constants & WR presets
- `lib/waveguide/physics.ts` — Mode generation & EM equations
- `lib/waveguide/algorithms.ts` — Custom Merge Sort, Degeneracy detection, Linear & Binary Search
- `lib/waveguide/analyzer.ts` — Orchestrator combining physics + DSA
- `lib/waveguide/filtering.ts` — Composable AND filter pipeline powered by custom DSA searches
- `lib/waveguide/csv.ts` — RFC-4180 formula-safe CSV export helper
- `components/InputForm.tsx`
- `components/SummaryCards.tsx`
- `components/TopModesAndDegenerates.tsx`
- `components/SearchFilterPanel.tsx`
- `components/ModesTable.tsx`
- `components/SpectrumChart.tsx`
- `components/ComplexitySection.tsx`
- `components/ThemeProvider.tsx`
- `components/OnboardingTour.tsx`
- `__tests__/waveguide.test.ts`
- `docs/LOCAL_SETUP.md`, `docs/HOW_IT_WORKS.md`, `docs/API_REFERENCE.md`

## Core Data Contracts (`lib/waveguide/types.ts`)
- `ModeType = "TE" | "TM"`
- `PropagationStatus = "Propagating" | "Evanescent"`
- `WaveguideInput`: `{ a_mm: number; b_mm: number; f_GHz: number; m_max: number; n_max: number }`
- `ModeRecord`: `{ id: string; type: ModeType; m: number; n: number; fc_GHz: number; status: PropagationStatus; beta: number | null; vp: number | null; vg: number | null; impedance: number | null }`
- `DegenerateGroup`: `{ fc_GHz: number; modes: string[] }`
- `AnalysisResult`: `{ input, modes, totalModes, teCount, tmCount, dominantMode, firstFiveModes, degenerateGroups, propagatingCount, highestVpModes, lowestVgModes, metrics: { sortAlgorithm: "Merge Sort", sortTimeMs: number, comparisons: number } }`
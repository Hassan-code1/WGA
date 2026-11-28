# How It Works — wvmodule Architecture, Electromagnetics & Algorithms

**wvmodule** is a standalone Next.js 15 App Router RF and microwave engineering application. It combines air-filled rectangular waveguide electromagnetics with explicit, custom-implemented Data Structures & Algorithms (avoiding built-in `Array.prototype.sort`, `.find`, or `.filter` in the core DSA modules).

---

## 1. End-to-End Request & Data Flow

```mermaid
flowchart TD
    UI["Browser UI (app/page.tsx)"] -->|"Initial WR-90 sweep or Form Submit / Preset Click"| CACHE{"32-Entry Client LRU Cache"}
    CACHE -->|"Cache Hit"| RESP["Instant AnalysisResult"]
    CACHE -->|"Cache Miss"| API["POST /api/analyze (app/api/analyze/route.ts)"]
    API -->|"1. Rate Limit, Content-Type & 4 KB Guards"| ZOD["2. Zod Schema Validation"]
    ZOD -->|"Valid WaveguideInput"| ANALYZER["analyzeWaveguide() (lib/waveguide/analyzer.ts)"]
    ANALYZER -->|"Step 1"| PHYS["generateModes() (lib/waveguide/physics.ts)"]
    PHYS -->|"Unsorted ModeRecord[]"| SORT["mergeSort() (lib/waveguide/algorithms.ts)"]
    SORT -->|"Sorted ModeRecord[] + metrics"| DEGEN["findDegenerateModes() (lib/waveguide/algorithms.ts)"]
    DEGEN -->|"DegenerateGroup[] + single pass stats"| RESP["JSON AnalysisResult (HTTP 200)"]
    RESP -->|"Updates Dashboard State"| DASH["4-Stage Workbench"]
    DASH -->|"KPIs & Clusters"| CARDS["SummaryCards & TopModesAndDegenerates"]
    DASH -->|"Visual Spectrum"| CHART["SpectrumChart (Lazy Recharts, 40/page)"]
    DASH -->|"Live Client Filtering"| FILTER["SearchFilterPanel -> filterModesPipeline()"]
    FILTER -->|"Filtered ModeRecord[]"| TABLE["ModesTable (Copy, Safe CSV, Print)"]
```

1. On initial load, `app/page.tsx` automatically triggers a `POST /api/analyze` request for **WR-90 (X-Band)**: `a_mm = 22.86`, `b_mm = 10.16`, `f_GHz = 10`, `m_max = 2`, `n_max = 2`. Repeated parameter sweeps hit a 32-entry in-memory LRU cache before issuing network calls.
2. `app/api/analyze/route.ts` runs in the **Node.js runtime**, enforcing per-IP sliding-window rate limits (`60 req/min`), strict `application/json` `Content-Type` checks, streaming body size limits (max `4,096` bytes), JSON syntax checks, and Zod numeric constraints, then calls `analyzeWaveguide(input)`.
3. `analyzeWaveguide` generates all valid modes, sorts them ascending by cutoff frequency $f_c$ with a custom stable Merge Sort, groups degenerate modes, and extracts propagating counts and velocity extremes.
4. The frontend renders KPI cards, top-5 modes, degenerate clusters, the lazy-loaded cutoff spectrum bar chart, the custom-DSA filter bar, the full sorted table, the live algorithmic telemetry panel, the 3D/2D Maxwell field visualizer, and the 2-port RF Network Lab.

---

## 2. Electromagnetics & Physics Model (`lib/waveguide/physics.ts`, `constants.ts`)

The solver models an **air-filled rectangular metallic waveguide** ($\varepsilon_r = 1$, $\mu_r = 1$) with broad wall $a$ and narrow wall $b$.

### Physical Constants (`lib/waveguide/constants.ts`)

| Constant | Value | Meaning |
| :--- | :--- | :--- |
| `C_LIGHT` | `2.99792458e8` m/s | Speed of light in vacuum / air |
| `ETA_0` | `376.730313668` Ω | Intrinsic impedance of free space ($120\pi$) |
| `DEGENERACY_EPSILON` | `1e-4` GHz | Max $\Delta f_c$ for grouping degenerate modes |

### Built-In Standard Waveguide Presets

| Preset | Band | Broad Wall $a$ | Narrow Wall $b$ | Default $f$ | Notable Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `WR-90` | X-Band | `22.86 mm` | `10.16 mm` | `10 GHz` | Dominant $\text{TE}_{10}$ at $f_c \approx 6.5571\text{ GHz}$; single-mode propagation at $10\text{ GHz}$ |
| `WR-137` | C-Band | `34.85 mm` | `15.80 mm` | `6 GHz` | Dominant $\text{TE}_{10}$ at $f_c \approx 4.3012\text{ GHz}$ |
| `WR-62` | Ku-Band | `15.80 mm` | `7.90 mm` | `15 GHz` | Exact $a = 2b$ aspect ratio producing $\text{TE}_{20}/\text{TE}_{01}$ degeneracy ($f_c \approx 18.974\text{ GHz}$) |

### Mode Generation Rules (`generateModes`)

- Inputs are converted to SI units: $a_m = a_{\text{mm}} \times 10^{-3}$, $b_m = b_{\text{mm}} \times 10^{-3}$, $f_{\text{Hz}} = f_{\text{GHz}} \times 10^9$.
- Loops $m \in [0, m_{\max}]$ and $n \in [0, n_{\max}]$:
  - Skips $(m = 0, n = 0)$ because no trivial field solution exists.
  - Emits `TE{m}{n}` for every remaining $(m, n)$ pair.
  - Emits `TM{m}{n}` **only when $m \ge 1$ and $n \ge 1$** (because $\text{TM}_{m0}$ and $\text{TM}_{0n}$ vanish identically in a rectangular metallic guide).
- Mode IDs use `formatModeId`: single-digit indices format as `TE10` / `TM11`; when $m \ge 10$ or $n \ge 10$, a comma delimiter is inserted (`TE1,10` vs `TE11,0`) to prevent ID collisions, enforced with a `Set<string>`.

### Cutoff & Propagation Equations (`computeModeRecord`)

1. **Cutoff Frequency ($f_c$):**
   $$f_c = \frac{c}{2} \sqrt{\left(\frac{m}{a_m}\right)^2 + \left(\frac{n}{b_m}\right)^2}, \qquad f_{c,\text{GHz}} = \frac{f_c}{10^9}$$
   Implemented via `Math.hypot(m / a_m, n / b_m)` for numerical stability.

2. **Propagation Regime:**
   - **Propagating:** strictly when $f_{\text{GHz}} > f_{c,\text{GHz}}$ and $1 - (f_c/f)^2 > 0$ with finite outputs.
   - **Evanescent:** when $f_{\text{GHz}} \le f_{c,\text{GHz}}$ (including exact $f = f_c$). All propagation fields (`beta`, `vp`, `vg`, `impedance`) are set to `null` so `NaN` and `Infinity` are never produced.

3. **Propagating Parameters** (letting $R = \sqrt{1 - (f_c / f)^2}$ and $k_0 = 2\pi f_{\text{Hz}} / c$):
   - Phase constant: $\beta = k_0 R$ (rad/m)
   - Phase velocity: $v_p = c / R$ (m/s)
   - Group velocity: $v_g = c R$ (m/s) — satisfying $v_p \cdot v_g = c^2$
   - Wave impedance: $Z_{\text{TE}} = \eta_0 / R$ (Ω), $Z_{\text{TM}} = \eta_0 R$ (Ω)

---

## 3. Custom Data Structures & Algorithms (`lib/waveguide/algorithms.ts`, `filtering.ts`, `analyzer.ts`)

Core sorting, degeneracy grouping, and search/filtering avoid `Array.prototype.sort()`, `.find()`, and `.filter()` in favor of explicit algorithmic implementations:

| Function | Algorithm | Time Complexity | Space Complexity | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `mergeSort` | Top-down recursive Merge Sort | $O(N \log N)$ | $O(N)$ | Sorts `ModeRecord[]` ascending by `fc_GHz`. Uses `<=` so `TEmn` always precedes `TMmn` for equal cutoffs (stability). Measures `comparisons` and `sortTimeMs` via `performance.now()`. |
| `findDegenerateModes` | Single linear pass | $O(N)$ | $O(N)$ | Scans sorted modes and groups consecutive modes where `|fc_j - anchorFc| <= 1e-4` GHz, emitting clusters of length $\ge 2$. |
| `searchByModeName` | Linear scan | $O(N)$ | $O(1)$ | Normalizes query (`trim().toUpperCase().replace(/\s+/g, "")`) and returns exact match or `null`. |
| `searchModesByPrefix` | Linear scan | $O(N)$ | $O(k)$ | Normalizes query and collects all modes starting with prefix (e.g. `"te"` -> all TE modes), preserving ascending $f_c$ order. |
| `lowerBoundFc` | Binary search | $O(\log N)$ | $O(1)$ | First index in sorted array with `fc_GHz >= targetFc`. |
| `upperBoundFc` | Binary search | $O(\log N)$ | $O(1)$ | First index in sorted array with `fc_GHz > targetFc`. |
| `findModesBelowFrequency` | `lowerBoundFc` + slice | $O(\log N + k)$ | $O(k)$ | Returns all modes strictly below $f_{\text{target}}$ (`fc_GHz < fTargetGHz`). |
| `findModesInRange` | `lowerBoundFc` + `upperBoundFc` | $O(\log N + k)$ | $O(k)$ | Returns all modes within inclusive $[f_{\text{low}}, f_{\text{high}}]$. |

### Tie-Safe Velocity Extremes (`analyzer.ts`)

After `mergeSort`, `analyzeWaveguide` performs a single $O(N)$ pass to count TE/TM and propagating modes and find `highestVpModes` and `lowestVgModes` as arrays using `RELATIVE_TIE_EPSILON = 1e-12`, preserving degenerate ties (e.g., $\text{TE}_{01}$ and $\text{TE}_{20}$ in WR-62).

### Composable Client Filter Pipeline (`lib/waveguide/filtering.ts`)

`SearchFilterPanel.tsx` calls `filterModesPipeline(sortedModes, criteria)`, which chains active filters with **AND** semantics while keeping the ascending $f_c$ order intact:
1. `findModesBelowFrequency` (if `belowFreq > 0`)
2. `findModesInRange` (if `rangeLow` and/or `rangeHigh` is provided; flags `isRangeInvalid` if `low > high`)
3. `searchModesByPrefix` (if `modeQuery` is non-empty)

---

## 4. 4-Stage UI Workbench & Safety Features

- **`WorkbenchHeader.tsx`, `BrandLogo.tsx` & `GeometryDock.tsx` (`InputForm.tsx`, `lib/waveguide/workflow.ts`):** Sticky header with `BrandLogo` (`/logoWvmodule.svg` + CST geometric SVG fallback), `WR-90`/`WR-137`/`WR-62` presets, `? Tour`, `Print Report`, GitHub Connect link, and theme toggle, paired with the persistent Geometry Control Dock. `InputForm.tsx` validates `a_mm`, `b_mm`, `f_GHz` $\in (0, 10000]$ and integer `m_max`, `n_max` $\in [0, 50]$ (requiring at least one index $\ge 1$) and shows an advisory if $a < b$; `GeometryDock.tsx` renders the live single-mode bandwidth $[f_{c1}, f_{c2}]$ and operating regime badge (`Single-Mode`, `Below Cutoff`, `Overmoded`, `Degenerate Dominant`).
- **`WorkflowTabs.tsx`:** Accessible 4-stage `tablist` (`Overview & Spectrum`, `Mode Explorer & DSA`, `Field Patterns`, `RF Network Lab`) with roving `tabIndex` and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation.
- **`SummaryCards.tsx` & `TopModesAndDegenerates.tsx` (Stage 1):** Displays Dominant Mode, Propagating Modes (`propagatingCount / totalModes`), Highest Phase Velocity ($v_p$), Lowest Group Velocity ($v_g$) with copy-to-clipboard, first 5 modes in ascending $f_c$ order, and detected degenerate mode clusters.
- **`SpectrumChart.tsx` (Stage 1):** Lazy-loaded Recharts `BarChart` comparing each mode's $f_c$ against a dashed red reference line for operating frequency $f$, paginating at **40 bars per page** so sweeps up to $50 \times 50$ (`5,100` modes) stay legible and responsive.
- **`SearchFilterPanel.tsx` (Stage 2):** Live mode-search & cutoff-filter controls with active filter pills, match counter badge (`Matched X of Y modes`), and `Reset All`.
- **`ModesTable.tsx` & `lib/waveguide/csv.ts` (Stage 2):** Displays rank, mode ID, TE/TM badge, $f_c$, status, $\beta$, $v_p$, $v_g$, $Z$, per-row **View Fields** quick-jump to Stage 3, per-row copy, unified Light-mode `window.print()` report (`@media print` in `app/globals.css` + `PrintGeometrySummary.tsx`), and RFC-4180 CSV export. `sanitizeCsvCell` neutralizes spreadsheet formula injection by prefixing values matching `/^[=+\-@\t\r\n]|^\s+[=+\-@]/` with `'`.
- **`ComplexitySection.tsx` (Stage 2):** Collapsible panel explaining the Big-O complexity alongside live Merge Sort timing (`ms`) and comparison count.
- **`FieldPatternViewer.tsx` & `lib/waveguide/fields.ts` (Stage 3):** Lazy-loaded procedural HiDPI HTML5 Canvas visualizer evaluating exact closed-form $\text{TE}_{mn}$ / $\text{TM}_{mn}$ Maxwell fields across an interactive `3D Block (CST View)` and `2D XY`, `XZ`, `YZ` planes with E/H vector toggles, intensity heatmap, out-of-plane `⊙`/`⊗` glyphs, and a "How to Identify This Mode" callout.
- **`RfNetworkLab.tsx`, `SmithChart.tsx` & `lib/waveguide/rfNetwork.ts` (Stage 4):** Lazy-loaded 120-point 2-port ABCD frequency sweep over $[0.5 f_c, 2.0 f_c]$ with **dB / Linear** $S_{11}/S_{21}$ plots, VSWR chart (`2.0` threshold), configurable length $L$, port impedance $Z_0$, load presets/custom $Z_L$, and an interactive custom SVG Smith Chart plotting $\Gamma_{\text{in}}(f)$ and normalized $z = r + jx$.
- **`ThemeProvider.tsx` & `OnboardingTour.tsx`:** Light ("CST Studio Suite") / Dark ("Dark CAD") theme switching with an inline FOUC-prevention script in `app/layout.tsx`, plus a lazy-loaded **7-step tab-aware** keyboard-navigable (`ArrowLeft`, `ArrowRight`, `Escape`, `Tab` trap) spotlight tour (`waveguide_tour_completed_v2`).

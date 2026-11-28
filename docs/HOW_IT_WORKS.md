# How It Works — Architecture, Electromagnetics & Algorithms

The **Rectangular Waveguide Propagation Analyzer (`WGA`)** is a full-stack Next.js 15 App Router application designed for **ECT 307**. It combines air-filled rectangular waveguide electromagnetics with explicit, custom-implemented Data Structures & Algorithms (no built-in `Array.prototype.sort`, `.find`, or `.filter` in the core DSA modules).

---

## 1. End-to-End Request & Data Flow

```mermaid
flowchart TD
    UI["Browser UI (app/page.tsx)"] -->|"Initial WR-90 sweep or Form Submit / Preset Click"| API["POST /api/analyze (app/api/analyze/route.ts)"]
    API -->|"1. Content-Type & 16 KB Payload Guards"| ZOD["2. Zod Schema Validation"]
    ZOD -->|"Valid WaveguideInput"| ANALYZER["analyzeWaveguide() (lib/waveguide/analyzer.ts)"]
    ANALYZER -->|"Step 1"| PHYS["generateModes() (lib/waveguide/physics.ts)"]
    PHYS -->|"Unsorted ModeRecord[]"| SORT["mergeSort() (lib/waveguide/algorithms.ts)"]
    SORT -->|"Sorted ModeRecord[] + metrics"| DEGEN["findDegenerateModes() (lib/waveguide/algorithms.ts)"]
    DEGEN -->|"DegenerateGroup[] + single pass stats"| RESP["JSON AnalysisResult (HTTP 200)"]
    RESP -->|"Updates Dashboard State"| DASH["Dashboard Components"]
    DASH -->|"KPIs & Clusters"| CARDS["SummaryCards & TopModesAndDegenerates"]
    DASH -->|"Visual Spectrum"| CHART["SpectrumChart (Recharts, 40/page)"]
    DASH -->|"Live Client Filtering"| FILTER["SearchFilterPanel -> filterModesPipeline()"]
    FILTER -->|"Filtered ModeRecord[]"| TABLE["ModesTable (Copy, Safe CSV, Print)"]
```

1. On initial load, `app/page.tsx` automatically triggers a `POST /api/analyze` request for **WR-90 (X-Band)**: `a_mm = 22.86`, `b_mm = 10.16`, `f_GHz = 10`, `m_max = 2`, `n_max = 2`.
2. `app/api/analyze/route.ts` runs in the **Node.js runtime**, validates headers, body size (max `16,384` bytes), JSON syntax, and Zod numeric constraints, then calls `analyzeWaveguide(input)`.
3. `analyzeWaveguide` generates all valid modes, sorts them ascending by cutoff frequency $f_c$ with a custom stable Merge Sort, groups degenerate modes, and extracts propagating counts and velocity extremes.
4. The frontend renders KPI cards, top-5 modes, degenerate clusters, the cutoff spectrum bar chart, the custom-DSA filter bar, the full sorted table, and the live algorithmic telemetry panel.

---

## 2. Electromagnetics & Physics Model (`lib/waveguide/physics.ts`, `constants.ts`)

The analyzer models an **air-filled rectangular metallic waveguide** ($\varepsilon_r = 1$, $\mu_r = 1$) with broad wall $a$ and narrow wall $b$.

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

## 4. UI Components & Safety Features

- **`InputForm.tsx`:** Validates `a_mm`, `b_mm`, `f_GHz` $\in (0, 10000]$ and integer `m_max`, `n_max` $\in [0, 50]$ (requiring at least one index $\ge 1$). Displays an informational advisory banner if $a < b$ (since standard convention defines $a \ge b$ so $\text{TE}_{10}$ is dominant).
- **`SummaryCards.tsx`:** Displays Dominant Mode, Propagating Modes (`propagatingCount / totalModes`), Highest Phase Velocity ($v_p$), and Lowest Group Velocity ($v_g$) with copy-to-clipboard buttons and a quick "Load WR-90" reset when 0 modes propagate.
- **`TopModesAndDegenerates.tsx`:** Shows the first 5 modes in ascending $f_c$ order and all detected degenerate mode clusters.
- **`SpectrumChart.tsx`:** Renders a Recharts `BarChart` comparing each mode's $f_c$ against a dashed red reference line for operating frequency $f$, paginating at **40 bars per page** so sweeps up to $50 \times 50$ (`5,100` modes) stay legible and responsive.
- **`SearchFilterPanel.tsx`:** Live Task D controls with active filter pills, match counter badge (`Matched X of Y modes`), and `Reset All`.
- **`ModesTable.tsx` & `lib/waveguide/csv.ts`:** Displays rank, mode ID, TE/TM badge, $f_c$, status, $\beta$, $v_p$, $v_g$, $Z$, per-row copy, `window.print()` datasheet view (`@media print` in `app/globals.css`), and RFC-4180 CSV export. `sanitizeCsvCell` neutralizes spreadsheet formula injection by prefixing values matching `/^[=+\-@\t\r\n]|^\s+[=+\-@]/` with `'`.
- **`ComplexitySection.tsx`:** Collapsible panel explaining the Big-O complexity alongside live Merge Sort timing (`ms`) and comparison count.
- **`ThemeProvider.tsx` & `OnboardingTour.tsx`:** Light ("Datasheet") / Dark ("VNA Dark") theme switching with an inline FOUC-prevention script in `app/layout.tsx`, plus a 5-step keyboard-navigable (`ArrowLeft`, `ArrowRight`, `Escape`, `Tab` trap) spotlight tour.

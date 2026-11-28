# Physics, Algorithms & Analytical Benchmarks

## Constants (Air-filled waveguide: $\varepsilon_r = 1, \mu_r = 1$)
- `C_LIGHT = 2.99792458e8` (m/s)
- `ETA_0 = 376.730313668` ($\Omega$, $120\pi$)
- `DEGENERACY_EPSILON = 1e-4` (GHz)
- `MU_0 = 4 * Math.PI * 1e-7` (H/m, in `lib/waveguide/rfNetwork.ts`)
- `EPSILON_0 = 1 / (MU_0 * C_LIGHT * C_LIGHT)` (F/m, in `lib/waveguide/rfNetwork.ts`)

## Presets
- **WR-90 (X-Band):** `a = 22.86 mm, b = 10.16 mm, f = 10 GHz`
- **WR-137 (C-Band):** `a = 34.85 mm, b = 15.80 mm, f = 6 GHz`
- **WR-62 (Ku-Band, $a = 2b$):** `a = 15.80 mm, b = 7.90 mm, f = 15 GHz`

## Electromagnetics Rules (`lib/waveguide/physics.ts`)
- Convert `a_m = a_mm * 1e-3`, `b_m = b_mm * 1e-3`, `f_Hz = f_GHz * 1e9`.
- **Mode Generation:** Loop `m = 0..m_max`, `n = 0..n_max`. Skip `(m === 0 && n === 0)`. Always emit `TE{m}{n}`. Emit `TM{m}{n}` ONLY if `m >= 1 && n >= 1`. Format multi-digit indices (`m >= 10 || n >= 10`) with comma separation (`TE1,10` vs `TE11,0`) via `formatModeId` and enforce uniqueness with a `Set<string>`.
- **Cutoff Frequency:** `fc_Hz = (C_LIGHT / 2) * Math.hypot(m / a_m, n / b_m)`, `fc_GHz = fc_Hz / 1e9`.
- **Propagation Status:** `"Propagating"` strictly if `f_GHz > fc_GHz` (and `1 - (fc/f)^2 > 0` with finite parameters). If `f_GHz <= fc_GHz` (including exact `f === fc`), mark `"Evanescent"` and set `beta, vp, vg, impedance` to `null` (never `Infinity` or `NaN`).
- **Propagating Parameters:** Let `R = sqrt(1 - (fc_GHz / f_GHz)^2)` and `k0 = (2 * Math.PI * f_Hz) / C_LIGHT`:
  - `beta = k0 * R` (rad/m)
  - `vp = C_LIGHT / R` (m/s)
  - `vg = C_LIGHT * R` (m/s)
  - `Z_TE = ETA_0 / R` ($\Omega$), `Z_TM = ETA_0 * R` ($\Omega$)
- **Extremes (`lib/waveguide/analyzer.ts`):** `highestVpModes` and `lowestVgModes` return arrays (`ModeRecord[]`) with `RELATIVE_TIE_EPSILON = 1e-12` to preserve degenerate ties among propagating modes.

## Custom Algorithms Engine (`lib/waveguide/algorithms.ts`, `filtering.ts`)
Core sorting, degeneracy grouping, and search/filtering routines are implemented explicitly without calling `Array.prototype.sort()`, `.find()`, or `.filter()`:
1. **Merge Sort (`mergeSort`):** Ascending by `fc_GHz`. Uses `<=` on merge comparison to preserve stability (`TEmn` before `TMmn`). Tracks `{ comparisons }` and elapsed `performance.now()` ms. Complexity: $O(N \log N)$ time, $O(N)$ auxiliary space.
2. **Degenerate Detection (`findDegenerateModes`):** Single $O(N)$ linear pass over the sorted array grouping consecutive entries where `Math.abs(modes[j].fc_GHz - anchorFc) <= DEGENERACY_EPSILON`. Emits groups of length `>= 2`.
3. **Search Functions:**
   - `searchByModeName(modes, query)`: Normalize via `trim().toUpperCase().replace(/\s+/g, "")` and perform explicit linear scan ($O(N)$) returning the exact `ModeRecord` or `null`.
   - `searchModesByPrefix(modes, query)`: Normalize via `trim().toUpperCase().replace(/\s+/g, "")` and perform an explicit $O(N)$ linear scan collecting every `ModeRecord` whose uppercase `id` `.startsWith(normalized)`, preserving ascending $f_c$ order ($O(N)$ time, $O(k)$ space; empty query returns a shallow copy of all modes).
   - `lowerBoundFc(modes, target)` & `upperBoundFc(modes, target)`: Custom Binary Search ($O(\log N)$ time, $O(1)$ space).
   - `findModesBelowFrequency(modes, f_target)`: Uses `lowerBoundFc` ($O(\log N + k)$) for strict `fc_GHz < f_target`.
   - `findModesInRange(modes, f_low, f_high)`: Uses `lowerBoundFc` and `upperBoundFc` ($O(\log N + k)$) for inclusive `[f_low, f_high]`.
4. **Composable AND Filter Pipeline (`filterModesPipeline` in `lib/waveguide/filtering.ts`):**
   - Chains active mode-explorer controls sequentially using **AND** semantics while maintaining ascending $f_c$ order:
     `findModesBelowFrequency` (`belowFreq > 0`) $\rightarrow$ `findModesInRange` (`rangeLow` / `rangeHigh`; flags `isRangeInvalid` when `low > high`) $\rightarrow$ `searchModesByPrefix` (`modeQuery`).

## Field Pattern Equations (`lib/waveguide/fields.ts`)
For a rectangular waveguide of inner dimensions $(a_m, b_m)$ and mode $(m, n)$ with $k_x = \frac{m\pi}{a_m}$, $k_y = \frac{n\pi}{b_m}$, and $k_c^2 = k_x^2 + k_y^2$:
- Define transverse and longitudinal scaling factors in `evaluateModeFieldPoint`:
  $$\text{txFactor} = \frac{\text{transverseScale} \cdot \sin(\phi) \cdot \text{attenuation}}{k_c^2}, \qquad \text{longFactor} = \cos(\phi) \cdot \text{attenuation}$$
  where $\phi = \beta z - \text{phaseRad}$ for propagating modes (fixed at $\phi = \pi/2$, $z = \lambda_g / 4$ on the static XY cross-section) and $\phi = \pi/2$ with $\text{attenuation} = e^{-\alpha z}$ for evanescent slices ($\alpha = \sqrt{\max(0, k_c^2 - k_0^2)}$, $\lambda_g = 2\pi / \beta$).
- **$\text{TE}_{mn}$ Modes ($E_z = 0$):**
  $$E_x = k_y \cos(k_x x) \sin(k_y y) \cdot \text{txFactor}, \quad E_y = -k_x \sin(k_x x) \cos(k_y y) \cdot \text{txFactor}, \quad E_z = 0$$
  $$H_x = k_x \sin(k_x x) \cos(k_y y) \cdot \text{txFactor}, \quad H_y = k_y \cos(k_x x) \sin(k_y y) \cdot \text{txFactor}, \quad H_z = \cos(k_x x) \cos(k_y y) \cdot \text{longFactor}$$
- **$\text{TM}_{mn}$ Modes ($H_z = 0$):**
  $$E_x = -k_x \cos(k_x x) \sin(k_y y) \cdot \text{txFactor}, \quad E_y = -k_y \sin(k_x x) \cos(k_y y) \cdot \text{txFactor}, \quad E_z = \sin(k_x x) \sin(k_y y) \cdot \text{longFactor}$$
  $$H_x = k_y \sin(k_x x) \cos(k_y y) \cdot \text{txFactor}, \quad H_y = -k_x \cos(k_x x) \sin(k_y y) \cdot \text{txFactor}, \quad H_z = 0$$
- **3D & 2D Projections:**
  - **3D Block (`createWaveguide3DContext`, `evaluateWaveguide3DPoint`, `cstJetColor`):** Evaluates normalized field magnitude across a $2\lambda_g$ block (or evanescent decay span) with traveling-wave phase shift `phaseRad` and CST Rainbow (Jet) color mapping.
  - **XY Cross-Section (`sampleXYCrossSection`, $z = \lambda_g/4$ or $0$):** Horizontal $u = x/a_m$, Vertical $v = y/b_m$; in-plane $(E_x, E_y)$ / $(H_x, H_y)$, out-of-plane $E_z$ / $H_z$.
  - **XZ Top View (`sampleXZTopView`, $y = b_m/2$):** Horizontal $u = z/z_{\text{span}}$, Vertical $v = x/a_m$; in-plane $(E_z, E_x)$ / $(H_z, H_x)$, out-of-plane $E_y$ / $H_y$.
  - **YZ Side View (`sampleYZSideView`, $x = a_m/2$):** Horizontal $u = z/z_{\text{span}}$, Vertical $v = y/b_m$; in-plane $(E_z, E_y)$ / $(H_z, H_y)$, out-of-plane $E_x$ / $H_x$.
- **Tangential E-Field Wall Boundary Conditions:**
  - Along horizontal metal walls $y = 0$ and $y = b_m$: $\sin(k_y y) = 0 \implies E_x = 0$ and $E_z = 0$.
  - Along vertical metal walls $x = 0$ and $x = a_m$: $\sin(k_x x) = 0 \implies E_y = 0$ and $E_z = 0$.

## RF Network & Transmission-Line Model (`lib/waveguide/rfNetwork.ts` & `components/SmithChart.tsx`)
`computeRfNetworkSweep` generates a 120-point sweep (`RF_SWEEP_POINT_COUNT = 120`) over $[\min(0.5 f_c, f), \max(2.0 f_c, f)]$ with the operating frequency $f$ explicitly included, evaluating `evaluateRfNetworkPoint` at each frequency:
- **Propagation Constant & Wave Impedance:**
  - **Propagating ($f > f_c$, $k_0 > k_c$):** $\gamma = j\beta$ where $\beta = \sqrt{k_0^2 - k_c^2}$, and $Z_w = \eta_0 / \sqrt{1 - (f_c/f)^2}$ (TE) or $\eta_0 \sqrt{1 - (f_c/f)^2}$ (TM).
  - **Evanescent ($f \le f_c$):** $\gamma = \alpha$ where $\alpha = \sqrt{k_c^2 - k_0^2}$, and purely reactive $Z_w = j\omega\mu_0 / \alpha$ (TE) or $-j\alpha / (\omega\epsilon_0)$ (TM).
- **2-Port ABCD Matrix** for waveguide section length $L$ (in meters):
  - **Propagating ($\theta = \beta L$):** $A = D = \cos\theta,\ B = j Z_w \sin\theta,\ C = j \sin\theta / Z_w$.
  - **Evanescent ($\gamma L = \alpha L$):** $A = D = \cosh(\alpha L),\ B = Z_w \sinh(\alpha L),\ C = \sinh(\alpha L) / Z_w$.
- **2-Port Scattering Parameters** (referenced to port impedance $Z_0$, defaulted by `resolveDefaultZ0` to the mode's wave impedance at $f$ or $\eta_0$ when evanescent):
  $$\Delta = A + \frac{B}{Z_0} + C Z_0 + D, \qquad S_{11} = \frac{A + B/Z_0 - C Z_0 - D}{\Delta}, \qquad S_{21} = \frac{2}{\Delta}$$
  - Satisfies lossless passivity $|S_{11}|^2 + |S_{21}|^2 = 1$ in the propagating regime.
  - Linear magnitudes are converted to dB via $S_{ij,\text{dB}} = \max(-60,\ \min(0,\ 20\log_{10}(\max(|S_{ij}|, 10^{-6}))))$.
- **Input Impedance, Reflection Coefficient & VSWR:**
  - **Propagating (pole-free $\cos/\sin$ ratio):** $Z_{\text{in}} = Z_w \frac{Z_L \cos\theta + j Z_w \sin\theta}{Z_w \cos\theta + j Z_L \sin\theta}$.
  - **Evanescent:** $Z_{\text{in}} = Z_w \frac{Z_L + Z_w \tanh(\alpha L)}{Z_w + Z_L \tanh(\alpha L)}$.
  - **Reflection & Standing-Wave Ratio:** $\Gamma_{\text{in}} = \frac{Z_{\text{in}} - Z_0}{Z_{\text{in}} + Z_0}$, $\text{VSWR} = \min\!\left(20,\ \frac{1 + |\Gamma_{\text{in}}|}{1 - |\Gamma_{\text{in}}|}\right)$.
- **Smith Chart Normalization (`components/SmithChart.tsx`):**
  - Normalized impedance $z = r + jx = Z_{\text{in}} / Z_0$ maps to $\Gamma_{\text{in}}$ inside the unit circle ($|\Gamma| \le 1$), rendered at $(C + \text{Re}(\Gamma_{\text{in}})R,\ C - \text{Im}(\Gamma_{\text{in}})R)$ over constant-resistance circles $r \in \{0.2, 0.5, 1, 2, 5\}$ and constant-reactance arcs $x \in \{\pm 0.5, \pm 1, \pm 2\}$.

## Ground-Truth Verification Benchmarks
- **WR-90 (`m_max=2, n_max=2, f=10`):** 12 total modes (8 TE, 4 TM); dominant = `TE10` ($f_c \approx 6.5571\text{ GHz}$); propagating = 1 (`TE10`); $\beta \approx 158.24\text{ rad/m}$; $v_p \approx 3.9707 \times 10^8\text{ m/s}$; $v_g \approx 2.2635 \times 10^8\text{ m/s}$; $Z_{\text{TE}} \approx 498.97\ \Omega$; degenerate pairs include `TE11/TM11` ($16.1455\text{ GHz}$) and `TE21/TM21` ($19.7365\text{ GHz}$).
- **WR-137 (`m_max=2, n_max=2, f=6`):** 12 total modes; dominant = `TE10` ($f_c \approx 4.3012\text{ GHz}$); propagating = 1 (`TE10`).
- **WR-62 (`m_max=2, n_max=2`):** `TE20` and `TE01` grouped as degenerate ($f_c \approx 18.974\text{ GHz}$).

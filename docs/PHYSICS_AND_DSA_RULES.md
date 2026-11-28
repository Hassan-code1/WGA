# Physics, Algorithms & Analytical Benchmarks

## Constants (Air-filled waveguide: ε_r = 1, μ_r = 1)
- `C_LIGHT = 2.99792458e8` (m/s)
- `ETA_0 = 376.730313668` (Ω, 120π)
- `DEGENERACY_EPSILON = 1e-4` (GHz)

## Presets
- **WR-90 (X-Band):** `a = 22.86 mm, b = 10.16 mm, f = 10 GHz`
- **WR-137 (C-Band):** `a = 34.85 mm, b = 15.80 mm, f = 6 GHz`
- **WR-62 (Ku-Band, a = 2b):** `a = 15.80 mm, b = 7.90 mm, f = 15 GHz`

## Electromagnetics Rules (`lib/waveguide/physics.ts`)
- Convert `a_m = a_mm * 1e-3`, `b_m = b_mm * 1e-3`, `f_Hz = f_GHz * 1e9`.
- **Mode Generation:** Loop `m = 0..m_max`, `n = 0..n_max`. Skip `(m === 0 && n === 0)`. Always emit `TE{m}{n}`. Emit `TM{m}{n}` ONLY if `m >= 1 && n >= 1`. Enforce uniqueness with a `Set<string>`.
- **Cutoff Frequency:** `fc_Hz = (c / 2) * sqrt((m / a_m)^2 + (n / b_m)^2)`, `fc_GHz = fc_Hz / 1e9`.
- **Propagation Status:** `"Propagating"` strictly if `f_GHz > fc_GHz`. If `f_GHz <= fc_GHz` (including exact `f === fc`), mark `"Evanescent"` and set `beta, vp, vg, impedance` to `null` (never `Infinity` or `NaN`).
- **Propagating Parameters:** Let `R = sqrt(1 - (fc_GHz / f_GHz)^2)` and `k0 = (2 * Math.PI * f_Hz) / c`:
  - `beta = k0 * R` (rad/m)
  - `vp = c / R` (m/s)
  - `vg = c * R` (m/s)
  - `Z_TE = ETA_0 / R` (Ω), `Z_TM = ETA_0 * R` (Ω)
- **Extremes:** `highestVpModes` and `lowestVgModes` must return arrays to preserve degenerate ties among propagating modes.

## Mandatory Custom Algorithms (`lib/waveguide/algorithms.ts`)
**FORBIDDEN:** Do NOT use `Array.prototype.sort()`, `.find()`, or `.filter()` for the core sorting, degeneracy, or Task D search operations.
1. **Merge Sort (`mergeSort`):** Ascending by `fc_GHz`. Use `<=` on merge comparison to preserve stability (`TEmn` before `TMmn`). Track `{ comparisons }` and elapsed `performance.now()` ms. Complexity: `O(N log N)` time, `O(N)` space.
2. **Degenerate Detection (`findDegenerateModes`):** Single `O(N)` linear pass over the sorted array grouping consecutive entries where `Math.abs(modes[j].fc_GHz - modes[i].fc_GHz) <= DEGENERACY_EPSILON`. Emit groups of length `>= 2`.
3. **Search Functions:**
   - `searchByModeName(modes, query)`: Normalize via `trim().toUpperCase().replace(/\s+/g, "")` and perform explicit linear scan (`O(N)`).
   - `lowerBoundFc(modes, target)` & `upperBoundFc(modes, target)`: Custom Binary Search (`O(log N)`).
   - `findModesBelowFrequency(modes, f_target)`: Uses `lowerBoundFc` (`O(log N + k)`).
   - `findModesInRange(modes, f_low, f_high)`: Uses `lowerBoundFc` and `upperBoundFc` (`O(log N + k)`).

## Ground-Truth Verification Benchmarks
- **WR-90 (`m_max=2, n_max=2, f=10`):** 12 total modes (8 TE, 4 TM); dominant = `TE10` (`fc ≈ 6.5571 GHz`); propagating = 1 (`TE10`); `beta ≈ 158.13 rad/m`; `vp ≈ 3.970e8 m/s`; `vg ≈ 2.264e8 m/s`; `Z_TE ≈ 498.89 Ω`; degenerate pairs include `TE11/TM11` (`16.1455 GHz`) and `TE21/TM21` (`19.7365 GHz`).
- **WR-62 (`m_max=2, n_max=2`):** `TE20` and `TE01` grouped as degenerate (`fc ≈ 18.974 GHz`).
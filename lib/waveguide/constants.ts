import type { WaveguidePreset } from "./types";

/** Speed of light in vacuum / air-filled waveguide (m/s). */
export const C_LIGHT = 2.99792458e8;

/** Intrinsic impedance of free space / air (Ohms, 120 * pi). */
export const ETA_0 = 376.730313668;

/** Cutoff frequency tolerance for grouping degenerate modes (GHz). */
export const DEGENERACY_EPSILON = 1e-4;

/** LocalStorage key tracking interactive product tour completion. */
export const TOUR_STORAGE_KEY = "waveguide_tour_completed_v2";

/** Standard rectangular waveguide presets for quick benchmark analysis. */
export const WAVEGUIDE_PRESETS: readonly WaveguidePreset[] = [
  {
    id: "WR-90",
    name: "WR-90 (X-Band)",
    band: "X-Band",
    a_mm: 22.86,
    b_mm: 10.16,
    f_GHz: 10,
    description: "Standard X-band rectangular waveguide (a = 22.86 mm, b = 10.16 mm)",
  },
  {
    id: "WR-137",
    name: "WR-137 (C-Band)",
    band: "C-Band",
    a_mm: 34.85,
    b_mm: 15.80,
    f_GHz: 6,
    description: "Standard C-band rectangular waveguide (a = 34.85 mm, b = 15.80 mm)",
  },
  {
    id: "WR-62",
    name: "WR-62 (Ku-Band, a = 2b)",
    band: "Ku-Band",
    a_mm: 15.80,
    b_mm: 7.90,
    f_GHz: 15,
    description: "Ku-band waveguide with 2:1 aspect ratio (a = 2b) exhibiting TE20/TE01 degeneracy",
  },
] as const;

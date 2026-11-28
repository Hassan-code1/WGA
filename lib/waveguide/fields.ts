import { C_LIGHT } from "./constants";
import type { ModeRecord, ModeType } from "./types";

/** Visualization view mode in Step 3 Mode ID Lab. */
export type FieldViewMode = "3d" | "xy" | "xz" | "yz";

/** Visualization slice plane in rectangular waveguide coordinates. */
export type FieldPlane = "xy" | "xz" | "yz";

const CST_JET_STOPS: ReadonlyArray<{ t: number; r: number; g: number; b: number }> = [
  { t: 0.0, r: 0, g: 0, b: 204 }, // #0000CC Deep Blue
  { t: 0.25, r: 0, g: 204, b: 255 }, // #00CCFF Cyan
  { t: 0.5, r: 0, g: 230, b: 77 }, // #00E64D Green
  { t: 0.75, r: 255, g: 230, b: 0 }, // #FFE600 Yellow
  { t: 1.0, r: 255, g: 26, b: 26 }, // #FF1A1A Vivid Red
];

function toHexByte(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

/**
 * Maps a normalized field magnitude t in [0, 1] through CST Studio Suite's
 * 5-stop Rainbow (Jet) colormap (#0000CC -> #00CCFF -> #00E64D -> #FFE600 -> #FF1A1A).
 */
export function cstJetColor(t: number): string {
  const clamped = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;

  for (let i = 0; i < CST_JET_STOPS.length - 1; i++) {
    const c0 = CST_JET_STOPS[i];
    const c1 = CST_JET_STOPS[i + 1];
    if (clamped <= c1.t || i === CST_JET_STOPS.length - 2) {
      const span = c1.t - c0.t;
      const u = span > 0 ? (clamped - c0.t) / span : 0;
      const r = c0.r + (c1.r - c0.r) * u;
      const g = c0.g + (c1.g - c0.g) * u;
      const b = c0.b + (c1.b - c0.b) * u;
      return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    }
  }

  return "#FF1A1A";
}

/** Exact point-evaluated electromagnetic field components for a TE or TM mode. */
export interface RawFieldComponents {
  Ex: number;
  Ey: number;
  Ez: number;
  Hx: number;
  Hy: number;
  Hz: number;
}

/** Normalized 2D projection for rendering vectors and out-of-plane symbols on a slice. */
export interface ProjectedFieldVector {
  /** In-plane horizontal component normalized to [-1, 1]. */
  u: number;
  /** In-plane vertical component normalized to [-1, 1]. */
  v: number;
  /** Out-of-plane component normalized to [-1, 1] (>0: out of page ⊙, <0: into page ⊗). */
  outOfPlane: number;
  /** Normalized vector magnitude in [0, 1]. */
  mag: number;
}

/** Single sampled grid point in a waveguide visualization plane. */
export interface FieldSample extends RawFieldComponents {
  /** Normalized horizontal coordinate in [0, 1]. */
  u: number;
  /** Normalized vertical coordinate in [0, 1]. */
  v: number;
  x_m: number;
  y_m: number;
  z_m: number;
  eVec: ProjectedFieldVector;
  hVec: ProjectedFieldVector;
  /** Normalized total field intensity in [0, 1] for heatmap rendering. */
  intensity: number;
}

/** Complete sampled 2D slice ready for HTML5 Canvas rendering. */
export interface FieldGridResult {
  plane: FieldPlane;
  cols: number;
  rows: number;
  width_m: number;
  height_m: number;
  lambdaG_m: number | null;
  alpha_Npm: number | null;
  isEvanescent: boolean;
  samples: FieldSample[];
}

export interface EvaluateFieldPointInput {
  type: ModeType;
  m: number;
  n: number;
  a_m: number;
  b_m: number;
  x_m: number;
  y_m: number;
  phi_rad: number;
  /** Optional phase offset (rad) for traveling-wave propagation along z: phi_rad - phaseRad. */
  phaseRad?: number;
  /** Multiplicative decay factor (e.g., exp(-alpha * z)) for evanescent propagation views. */
  attenuation?: number;
  /** Optional dimensionless scale factor applied to transverse (1/kc^2) terms for balanced 3D plots. */
  transverseScale?: number;
}

/**
 * Evaluates exact closed-form rectangular waveguide TE/TM field components at (x, y, phi - phaseRad).
 * Uses:
 * - kx = m * pi / a, ky = n * pi / b, kc^2 = kx^2 + ky^2
 * - TE_mn: Ez = 0; TM_mn: Hz = 0
 */
export function evaluateModeFieldPoint({
  type,
  m,
  n,
  a_m,
  b_m,
  x_m,
  y_m,
  phi_rad,
  phaseRad = 0,
  attenuation = 1,
  transverseScale = 1,
}: EvaluateFieldPointInput): RawFieldComponents {
  const kx = (m * Math.PI) / a_m;
  const ky = (n * Math.PI) / b_m;
  const kc2 = kx * kx + ky * ky;

  if (kc2 <= 0 || !Number.isFinite(kc2)) {
    return { Ex: 0, Ey: 0, Ez: 0, Hx: 0, Hy: 0, Hz: 0 };
  }

  const cosKxX = Math.cos(kx * x_m);
  const sinKxX = Math.sin(kx * x_m);
  const cosKyY = Math.cos(ky * y_m);
  const sinKyY = Math.sin(ky * y_m);
  const effectivePhi = phi_rad - phaseRad;
  const cosPhi = Math.cos(effectivePhi);
  const sinPhi = Math.sin(effectivePhi);

  const txFactor = (transverseScale * sinPhi * attenuation) / kc2;
  const longFactor = cosPhi * attenuation;

  if (type === "TE") {
    return {
      Ex: ky * cosKxX * sinKyY * txFactor,
      Ey: -kx * sinKxX * cosKyY * txFactor,
      Ez: 0,
      Hx: kx * sinKxX * cosKyY * txFactor,
      Hy: ky * cosKxX * sinKyY * txFactor,
      Hz: cosKxX * cosKyY * longFactor,
    };
  }

  return {
    Ex: -kx * cosKxX * sinKyY * txFactor,
    Ey: -ky * sinKxX * cosKyY * txFactor,
    Ez: sinKxX * sinKyY * longFactor,
    Hx: ky * sinKxX * cosKyY * txFactor,
    Hy: -kx * cosKxX * sinKyY * txFactor,
    Hz: 0,
  };
}

/**
 * Computes guide wavelength lambda_g (m) for propagating modes and attenuation alpha (Np/m)
 * for evanescent modes.
 */
export function computePropagationWaveParams(
  mode: Pick<ModeRecord, "fc_GHz" | "beta" | "status">,
  f_GHz: number
): {
  lambdaG_m: number | null;
  alpha_Npm: number | null;
  isEvanescent: boolean;
} {
  if (mode.status === "Propagating" && mode.beta !== null && mode.beta > 0) {
    return {
      lambdaG_m: (2 * Math.PI) / mode.beta,
      alpha_Npm: null,
      isEvanescent: false,
    };
  }

  const kc = (2 * Math.PI * mode.fc_GHz * 1e9) / C_LIGHT;
  const k0 = (2 * Math.PI * f_GHz * 1e9) / C_LIGHT;
  const radicand = Math.max(0, kc * kc - k0 * k0);
  return {
    lambdaG_m: null,
    alpha_Npm: Math.sqrt(radicand),
    isEvanescent: true,
  };
}

function finalizeGridSamples(
  rawPoints: Array<{
    u: number;
    v: number;
    x_m: number;
    y_m: number;
    z_m: number;
    raw: RawFieldComponents;
    ePlane: { u: number; v: number; out: number };
    hPlane: { u: number; v: number; out: number };
  }>
): FieldSample[] {
  let maxE = 0;
  let maxH = 0;

  for (const pt of rawPoints) {
    const eMag = Math.hypot(pt.ePlane.u, pt.ePlane.v, pt.ePlane.out);
    const hMag = Math.hypot(pt.hPlane.u, pt.hPlane.v, pt.hPlane.out);
    if (eMag > maxE) maxE = eMag;
    if (hMag > maxH) maxH = hMag;
  }

  const eScale = maxE > 1e-12 ? maxE : 1;
  const hScale = maxH > 1e-12 ? maxH : 1;

  return rawPoints.map((pt) => {
    const eu = pt.ePlane.u / eScale;
    const ev = pt.ePlane.v / eScale;
    const eOut = pt.ePlane.out / eScale;
    const eMag = Math.hypot(eu, ev, eOut);

    const hu = pt.hPlane.u / hScale;
    const hv = pt.hPlane.v / hScale;
    const hOut = pt.hPlane.out / hScale;
    const hMag = Math.hypot(hu, hv, hOut);

    const intensity = Math.min(1, Math.max(eMag, hMag));

    return {
      u: pt.u,
      v: pt.v,
      x_m: pt.x_m,
      y_m: pt.y_m,
      z_m: pt.z_m,
      ...pt.raw,
      eVec: { u: eu, v: ev, outOfPlane: eOut, mag: Math.min(1, eMag) },
      hVec: { u: hu, v: hv, outOfPlane: hOut, mag: Math.min(1, hMag) },
      intensity,
    };
  });
}

function getEvanescentSpanMeters(a_m: number, alpha_Npm: number | null): number {
  if (alpha_Npm !== null && alpha_Npm > 1e-6) {
    return Math.max(a_m, Math.min(3 / alpha_Npm, 3 * a_m));
  }
  return 2 * a_m;
}

/**
 * Samples the XY cross-section (0 <= x <= a, 0 <= y <= b).
 * Propagating modes are evaluated at z = lambda_g / 4 (phi = pi/2) so transverse E/H peak;
 * evanescent modes are evaluated at z = 0 with peak transverse pattern (phi = pi/2, attenuation = 1).
 */
export function sampleXYCrossSection(
  mode: ModeRecord,
  a_mm: number,
  b_mm: number,
  f_GHz: number,
  cols = 17,
  rows = 11,
  phaseRad = 0
): FieldGridResult {
  const a_m = a_mm * 1e-3;
  const b_m = b_mm * 1e-3;
  const { lambdaG_m, alpha_Npm, isEvanescent } = computePropagationWaveParams(mode, f_GHz);
  const z_m = !isEvanescent && lambdaG_m !== null ? lambdaG_m / 4 : 0;
  const phi_rad = Math.PI / 2;
  const kc = Math.hypot((mode.m * Math.PI) / a_m, (mode.n * Math.PI) / b_m);
  const transverseScale = mode.beta !== null && mode.beta > 0 ? mode.beta : kc > 0 ? kc : 1;

  const rawPoints: Array<{
    u: number;
    v: number;
    x_m: number;
    y_m: number;
    z_m: number;
    raw: RawFieldComponents;
    ePlane: { u: number; v: number; out: number };
    hPlane: { u: number; v: number; out: number };
  }> = [];

  for (let r = 0; r < rows; r++) {
    const v = rows === 1 ? 0.5 : (r + 0.5) / rows;
    const y_m = v * b_m;
    for (let c = 0; c < cols; c++) {
      const u = cols === 1 ? 0.5 : (c + 0.5) / cols;
      const x_m = u * a_m;

      const raw = evaluateModeFieldPoint({
        type: mode.type,
        m: mode.m,
        n: mode.n,
        a_m,
        b_m,
        x_m,
        y_m,
        phi_rad,
        phaseRad,
        attenuation: 1,
        transverseScale,
      });

      rawPoints.push({
        u,
        v,
        x_m,
        y_m,
        z_m,
        raw,
        ePlane: { u: raw.Ex, v: raw.Ey, out: raw.Ez },
        hPlane: { u: raw.Hx, v: raw.Hy, out: raw.Hz },
      });
    }
  }

  return {
    plane: "xy",
    cols,
    rows,
    width_m: a_m,
    height_m: b_m,
    lambdaG_m,
    alpha_Npm,
    isEvanescent,
    samples: finalizeGridSamples(rawPoints),
  };
}

/**
 * Samples the XZ top view along broad wall a (0 <= x <= a) and one guide wavelength lambda_g
 * (or decay length for evanescent modes), sliced at y = b / 2.
 */
export function sampleXZTopView(
  mode: ModeRecord,
  a_mm: number,
  b_mm: number,
  f_GHz: number,
  cols = 20,
  rows = 12,
  phaseRad = 0
): FieldGridResult {
  const a_m = a_mm * 1e-3;
  const b_m = b_mm * 1e-3;
  const y_m = b_m / 2;
  const { lambdaG_m, alpha_Npm, isEvanescent } = computePropagationWaveParams(mode, f_GHz);
  const zSpan_m =
    !isEvanescent && lambdaG_m !== null ? lambdaG_m : getEvanescentSpanMeters(a_m, alpha_Npm);

  const kc = Math.hypot((mode.m * Math.PI) / a_m, (mode.n * Math.PI) / b_m);
  const transverseScale = mode.beta !== null && mode.beta > 0 ? mode.beta : kc > 0 ? kc : 1;

  const rawPoints: Array<{
    u: number;
    v: number;
    x_m: number;
    y_m: number;
    z_m: number;
    raw: RawFieldComponents;
    ePlane: { u: number; v: number; out: number };
    hPlane: { u: number; v: number; out: number };
  }> = [];

  for (let r = 0; r < rows; r++) {
    const v = rows === 1 ? 0.5 : (r + 0.5) / rows;
    const x_m = v * a_m;
    for (let c = 0; c < cols; c++) {
      const u = cols === 1 ? 0.5 : (c + 0.5) / cols;
      const z_m = u * zSpan_m;
      const phi_rad =
        !isEvanescent && mode.beta !== null ? mode.beta * z_m : Math.PI / 2;
      const attenuation =
        isEvanescent && alpha_Npm !== null ? Math.exp(-alpha_Npm * z_m) : 1;

      const raw = evaluateModeFieldPoint({
        type: mode.type,
        m: mode.m,
        n: mode.n,
        a_m,
        b_m,
        x_m,
        y_m,
        phi_rad,
        phaseRad,
        attenuation,
        transverseScale,
      });

      rawPoints.push({
        u,
        v,
        x_m,
        y_m,
        z_m,
        raw,
        // Horizontal axis = z, vertical axis = x, out-of-plane = y
        ePlane: { u: raw.Ez, v: raw.Ex, out: raw.Ey },
        hPlane: { u: raw.Hz, v: raw.Hx, out: raw.Hy },
      });
    }
  }

  return {
    plane: "xz",
    cols,
    rows,
    width_m: zSpan_m,
    height_m: a_m,
    lambdaG_m,
    alpha_Npm,
    isEvanescent,
    samples: finalizeGridSamples(rawPoints),
  };
}

/**
 * Samples the YZ side view along narrow wall b (0 <= y <= b) and one guide wavelength lambda_g
 * (or decay length for evanescent modes), sliced at x = a / 2.
 */
export function sampleYZSideView(
  mode: ModeRecord,
  a_mm: number,
  b_mm: number,
  f_GHz: number,
  cols = 20,
  rows = 10,
  phaseRad = 0
): FieldGridResult {
  const a_m = a_mm * 1e-3;
  const b_m = b_mm * 1e-3;
  const x_m = a_m / 2;
  const { lambdaG_m, alpha_Npm, isEvanescent } = computePropagationWaveParams(mode, f_GHz);
  const zSpan_m =
    !isEvanescent && lambdaG_m !== null ? lambdaG_m : getEvanescentSpanMeters(a_m, alpha_Npm);

  const kc = Math.hypot((mode.m * Math.PI) / a_m, (mode.n * Math.PI) / b_m);
  const transverseScale = mode.beta !== null && mode.beta > 0 ? mode.beta : kc > 0 ? kc : 1;

  const rawPoints: Array<{
    u: number;
    v: number;
    x_m: number;
    y_m: number;
    z_m: number;
    raw: RawFieldComponents;
    ePlane: { u: number; v: number; out: number };
    hPlane: { u: number; v: number; out: number };
  }> = [];

  for (let r = 0; r < rows; r++) {
    const v = rows === 1 ? 0.5 : (r + 0.5) / rows;
    const y_m = v * b_m;
    for (let c = 0; c < cols; c++) {
      const u = cols === 1 ? 0.5 : (c + 0.5) / cols;
      const z_m = u * zSpan_m;
      const phi_rad =
        !isEvanescent && mode.beta !== null ? mode.beta * z_m : Math.PI / 2;
      const attenuation =
        isEvanescent && alpha_Npm !== null ? Math.exp(-alpha_Npm * z_m) : 1;

      const raw = evaluateModeFieldPoint({
        type: mode.type,
        m: mode.m,
        n: mode.n,
        a_m,
        b_m,
        x_m,
        y_m,
        phi_rad,
        phaseRad,
        attenuation,
        transverseScale,
      });

      rawPoints.push({
        u,
        v,
        x_m,
        y_m,
        z_m,
        raw,
        // Horizontal axis = z, vertical axis = y, out-of-plane = x
        ePlane: { u: raw.Ez, v: raw.Ey, out: raw.Ex },
        hPlane: { u: raw.Hz, v: raw.Hy, out: raw.Hx },
      });
    }
  }

  return {
    plane: "yz",
    cols,
    rows,
    width_m: zSpan_m,
    height_m: b_m,
    lambdaG_m,
    alpha_Npm,
    isEvanescent,
    samples: finalizeGridSamples(rawPoints),
  };
}

/** Precomputed geometry and normalization context for 3D rectangular waveguide rendering. */
export interface Waveguide3DContext {
  mode: ModeRecord;
  a_m: number;
  b_m: number;
  length_m: number;
  lambdaG_m: number | null;
  alpha_Npm: number | null;
  isEvanescent: boolean;
  beta_radPerM: number | null;
  transverseScale: number;
  ePeak: number;
  hPeak: number;
}

/**
 * Builds a 3D rectangular waveguide context with length ~2 guide wavelengths (or decay span
 * when evanescent) and exact mode-wide peak E/H magnitudes for steady CST Jet color scaling.
 */
export function createWaveguide3DContext(
  mode: ModeRecord,
  a_mm: number,
  b_mm: number,
  f_GHz: number
): Waveguide3DContext {
  const a_m = a_mm * 1e-3;
  const b_m = b_mm * 1e-3;
  const { lambdaG_m, alpha_Npm, isEvanescent } = computePropagationWaveParams(mode, f_GHz);
  const maxTransverse = Math.max(a_m, b_m);
  const length_m =
    !isEvanescent && lambdaG_m !== null
      ? Math.max(1.2 * maxTransverse, Math.min(2 * lambdaG_m, 7 * maxTransverse))
      : getEvanescentSpanMeters(a_m, alpha_Npm);

  const kc = Math.hypot((mode.m * Math.PI) / a_m, (mode.n * Math.PI) / b_m);
  const transverseScale = mode.beta !== null && mode.beta > 0 ? mode.beta : kc > 0 ? kc : 1;

  // Sample spatial + phase period once to determine exact global |E| and |H| peaks.
  let ePeak = 0;
  let hPeak = 0;
  const nx = 13;
  const ny = 11;
  const np = 12;
  for (let ip = 0; ip < np; ip++) {
    const phi_rad = (ip / np) * Math.PI;
    for (let ix = 0; ix < nx; ix++) {
      const x_m = (ix / (nx - 1)) * a_m;
      for (let iy = 0; iy < ny; iy++) {
        const y_m = (iy / (ny - 1)) * b_m;
        const raw = evaluateModeFieldPoint({
          type: mode.type,
          m: mode.m,
          n: mode.n,
          a_m,
          b_m,
          x_m,
          y_m,
          phi_rad,
          attenuation: 1,
          transverseScale,
        });
        const eMag = Math.hypot(raw.Ex, raw.Ey, raw.Ez);
        const hMag = Math.hypot(raw.Hx, raw.Hy, raw.Hz);
        if (eMag > ePeak) ePeak = eMag;
        if (hMag > hPeak) hPeak = hMag;
      }
    }
  }

  return {
    mode,
    a_m,
    b_m,
    length_m,
    lambdaG_m,
    alpha_Npm,
    isEvanescent,
    beta_radPerM: mode.beta,
    transverseScale,
    ePeak: ePeak > 1e-12 ? ePeak : 1,
    hPeak: hPeak > 1e-12 ? hPeak : 1,
  };
}

/**
 * Evaluates raw E/H vectors and normalized magnitudes (in [0, 1]) at a 3D point (x, y, z)
 * and traveling-wave phase offset phaseRad.
 */
export function evaluateWaveguide3DPoint(
  ctx: Waveguide3DContext,
  x_m: number,
  y_m: number,
  z_m: number,
  phaseRad = 0
): { raw: RawFieldComponents; eNorm: number; hNorm: number } {
  const phi_rad =
    !ctx.isEvanescent && ctx.beta_radPerM !== null
      ? ctx.beta_radPerM * z_m
      : Math.PI / 2;
  const attenuation =
    ctx.isEvanescent && ctx.alpha_Npm !== null ? Math.exp(-ctx.alpha_Npm * z_m) : 1;

  const raw = evaluateModeFieldPoint({
    type: ctx.mode.type,
    m: ctx.mode.m,
    n: ctx.mode.n,
    a_m: ctx.a_m,
    b_m: ctx.b_m,
    x_m,
    y_m,
    phi_rad,
    phaseRad,
    attenuation,
    transverseScale: ctx.transverseScale,
  });

  return {
    raw,
    eNorm: Math.min(1, Math.hypot(raw.Ex, raw.Ey, raw.Ez) / ctx.ePeak),
    hNorm: Math.min(1, Math.hypot(raw.Hx, raw.Hy, raw.Hz) / ctx.hPeak),
  };
}

/** Generates a plain-English beginner explanation for visually identifying a TE_mn or TM_mn mode. */
export function buildModeIdentificationGuide(mode: ModeRecord): {
  headline: string;
  lobeSummary: string;
  boundaryNote: string;
} {
  const xLobes =
    mode.m === 0
      ? "0 half-wave variations (uniform along x)"
      : `${mode.m} half-wave ${mode.m === 1 ? "lobe" : "lobes"} along the broad wall a (x-axis)`;
  const yLobes =
    mode.n === 0
      ? "0 half-wave variations (uniform along y)"
      : `${mode.n} half-wave ${mode.n === 1 ? "lobe" : "lobes"} along the narrow wall b (y-axis)`;

  const familyNote =
    mode.type === "TE"
      ? "Transverse Electric (Ez = 0): E-field vectors lie strictly in the XY cross-section, while longitudinal Hz forms closed H-field loops along z."
      : "Transverse Magnetic (Hz = 0): H-field vectors lie strictly in the XY cross-section, while longitudinal Ez peaks inside each lobe and vanishes on all walls.";

  return {
    headline: `${mode.id}: Count ${xLobes} and ${yLobes}.`,
    lobeSummary: familyNote,
    boundaryNote:
      "Tangential E-field is always zero at the conducting metal walls (Ex = 0 at y = 0, b and Ey = 0 at x = 0, a).",
  };
}

import { C_LIGHT, ETA_0 } from "./constants";
import { calculateCutoffFrequencyGHz } from "./physics";
import type { ModeRecord, ModeType } from "./types";

/** Vacuum permeability (H/m). */
export const MU_0 = 4 * Math.PI * 1e-7;

/** Vacuum permittivity (F/m). */
export const EPSILON_0 = 1 / (MU_0 * C_LIGHT * C_LIGHT);

/** Default number of frequency points in the RF network sweep. */
export const RF_SWEEP_POINT_COUNT = 120;

/** Floor in dB for S-parameter magnitude clamping. */
export const S_PARAM_DB_FLOOR = -60;

/** Maximum VSWR value plotted when |Gamma| -> 1. */
export const VSWR_MAX_CLAMP = 20;

/** Zero-dependency immutable complex number representation (re + j*im). */
export interface Complex {
  re: number;
  im: number;
}

/** Creates a Complex number with finite-value normalization. */
export function complex(re: number, im = 0): Complex {
  return {
    re: re === 0 ? 0 : re,
    im: im === 0 ? 0 : im,
  };
}

export function cAdd(a: Complex, b: Complex): Complex {
  return complex(a.re + b.re, a.im + b.im);
}

export function cSub(a: Complex, b: Complex): Complex {
  return complex(a.re - b.re, a.im - b.im);
}

export function cMul(a: Complex, b: Complex): Complex {
  return complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
}

export function cDiv(a: Complex, b: Complex): Complex {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) {
    return complex(0, 0);
  }
  return complex(
    (a.re * b.re + a.im * b.im) / denom,
    (a.im * b.re - a.re * b.im) / denom
  );
}

export function cAbs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

export function cArgDeg(a: Complex): number {
  return (Math.atan2(a.im, a.re) * 180) / Math.PI;
}

/** Complex hyperbolic cosine: cosh(x + jy) = cosh(x)cos(y) + j*sinh(x)sin(y). */
export function cCosh(z: Complex): Complex {
  return complex(
    Math.cosh(z.re) * Math.cos(z.im),
    Math.sinh(z.re) * Math.sin(z.im)
  );
}

/** Complex hyperbolic sine: sinh(x + jy) = sinh(x)cos(y) + j*cosh(x)sin(y). */
export function cSinh(z: Complex): Complex {
  return complex(
    Math.sinh(z.re) * Math.cos(z.im),
    Math.cosh(z.re) * Math.sin(z.im)
  );
}

/**
 * Numerically stable complex hyperbolic tangent: tanh(x + jy).
 * Avoids cosh/sinh overflow when |Re(z)| > 20.
 */
export function cTanh(z: Complex): Complex {
  if (z.re > 20) {
    return complex(1, 0);
  }
  if (z.re < -20) {
    return complex(-1, 0);
  }
  const cosh2x = Math.cosh(2 * z.re);
  const cos2y = Math.cos(2 * z.im);
  const denom = cosh2x + cos2y;
  if (denom === 0) {
    return complex(0, 0);
  }
  return complex(Math.sinh(2 * z.re) / denom, Math.sin(2 * z.im) / denom);
}

export interface RfNetworkParams {
  mode: ModeRecord;
  a_mm: number;
  b_mm: number;
  operatingFreqGHz: number;
  length_mm: number;
  z0_ohm: number;
  zL: Complex;
  pointCount?: number;
}

export interface RfSweepPoint {
  f_GHz: number;
  isPropagating: boolean;
  isOperatingFreq: boolean;
  gammaPropagation: Complex;
  zw: Complex;
  s11: Complex;
  s21: Complex;
  s11Mag: number;
  s21Mag: number;
  s11Db: number;
  s21Db: number;
  zIn: Complex | null;
  zNorm: Complex | null;
  gammaIn: Complex;
  gammaMag: number;
  gammaPhaseDeg: number;
  vswr: number;
}

export interface RfNetworkSweepResult {
  modeId: string;
  modeType: ModeType;
  fc_GHz: number;
  operatingFreqGHz: number;
  length_mm: number;
  z0_ohm: number;
  zL: Complex;
  points: RfSweepPoint[];
  operatingPoint: RfSweepPoint;
}

/**
 * Resolves the default reference port impedance Z0 (Ohms) for a mode at the
 * operating frequency: matches the mode's wave impedance when propagating,
 * or falls back to ETA_0 (~376.73 Ohms) when evanescent at f.
 */
export function resolveDefaultZ0(mode: ModeRecord): number {
  if (
    mode.status === "Propagating" &&
    mode.impedance !== null &&
    Number.isFinite(mode.impedance) &&
    mode.impedance > 0
  ) {
    return mode.impedance;
  }
  return ETA_0;
}

/** Converts linear S-parameter magnitude to dB, clamped at -60 dB. */
export function magnitudeToDb(mag: number): number {
  const safeMag = Math.max(mag, 1e-6);
  const db = 20 * Math.log10(safeMag);
  return Math.max(S_PARAM_DB_FLOOR, Math.min(0, Number.isFinite(db) ? db : S_PARAM_DB_FLOOR));
}

/**
 * Evaluates propagation, 2-port ABCD -> S-parameters, input impedance,
 * reflection coefficient, and VSWR at a single frequency f_GHz.
 */
export function evaluateRfNetworkPoint(params: {
  modeType: ModeType;
  fc_GHz: number;
  f_GHz: number;
  length_m: number;
  z0_ohm: number;
  zL: Complex;
  isOperatingFreq?: boolean;
}): RfSweepPoint {
  const { modeType, fc_GHz, f_GHz, length_m, z0_ohm, zL, isOperatingFreq = false } = params;

  const f_Hz = f_GHz * 1e9;
  const fc_Hz = fc_GHz * 1e9;
  const omega = 2 * Math.PI * f_Hz;
  const k0 = (2 * Math.PI * f_Hz) / C_LIGHT;
  const kc = (2 * Math.PI * fc_Hz) / C_LIGHT;
  const z0 = complex(z0_ohm, 0);

  const isPropagating = f_GHz > fc_GHz && k0 > kc;

  let gammaPropagation: Complex;
  let zw: Complex;
  let s11: Complex;
  let s21: Complex;
  let gammaIn: Complex;
  let zIn: Complex | null;

  if (isPropagating) {
    const beta = Math.sqrt(Math.max(0, k0 * k0 - kc * kc));
    const ratio = fc_GHz / f_GHz;
    const factor = Math.sqrt(Math.max(0, 1 - ratio * ratio));

    if (factor <= 1e-9 || beta <= 1e-12) {
      // Exact cutoff limit fallback
      gammaPropagation = complex(0, 0);
      zw = modeType === "TE" ? complex(0, 1e12) : complex(0, 0);
      const bTerm = modeType === "TE" ? complex(0, omega * MU_0 * length_m) : complex(0, 0);
      const cTerm = modeType === "TM" ? complex(0, omega * EPSILON_0 * length_m) : complex(0, 0);
      const bNorm = cDiv(bTerm, z0);
      const cNorm = cMul(cTerm, z0);
      const delta = cAdd(complex(2, 0), cAdd(bNorm, cNorm));
      s11 = cDiv(cSub(bNorm, cNorm), delta);
      s21 = cDiv(complex(2, 0), delta);

      const num = cAdd(zL, bTerm);
      const den = cAdd(complex(1, 0), cMul(cTerm, zL));
      zIn = cAbs(den) > 1e-12 ? cDiv(num, den) : null;
      gammaIn = cDiv(cSub(num, cMul(z0, den)), cAdd(num, cMul(z0, den)));
    } else {
      const zwReal = modeType === "TE" ? ETA_0 / factor : ETA_0 * factor;
      gammaPropagation = complex(0, beta);
      zw = complex(zwReal, 0);

      const theta = beta * length_m;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const A = complex(cosT, 0);
      const D = A;
      const B = complex(0, zwReal * sinT);
      const C = complex(0, sinT / zwReal);

      const bNorm = cDiv(B, z0);
      const cNorm = cMul(C, z0);
      const delta = cAdd(cAdd(A, bNorm), cAdd(cNorm, D));

      s11 = cDiv(cSub(cSub(cAdd(A, bNorm), cNorm), D), delta);
      s21 = cDiv(complex(2, 0), delta);

      // Z_in = Z_w * (Z_L + j Z_w tan(beta*L)) / (Z_w + j Z_L tan(beta*L))
      // Use cos/sin form to avoid tan(pi/2) poles completely:
      // Z_in = Z_w * (Z_L cos(theta) + j Z_w sin(theta)) / (Z_w cos(theta) + j Z_L sin(theta))
      const jSinT = complex(0, sinT);
      const num = cMul(zw, cAdd(cMul(zL, complex(cosT, 0)), cMul(zw, jSinT)));
      const den = cAdd(cMul(zw, complex(cosT, 0)), cMul(zL, jSinT));
      zIn = cAbs(den) > 1e-12 ? cDiv(num, den) : null;
      gammaIn = cDiv(cSub(num, cMul(z0, den)), cAdd(num, cMul(z0, den)));
    }
  } else {
    // Evanescent regime (f <= fc)
    const alpha = Math.sqrt(Math.max(0, kc * kc - k0 * k0));
    gammaPropagation = complex(alpha, 0);

    if (alpha <= 1e-9) {
      // Cutoff limit: alpha -> 0+
      zw = modeType === "TE" ? complex(0, 1e12) : complex(0, 0);
      const bTerm = modeType === "TE" ? complex(0, omega * MU_0 * length_m) : complex(0, 0);
      const cTerm = modeType === "TM" ? complex(0, omega * EPSILON_0 * length_m) : complex(0, 0);
      const bNorm = cDiv(bTerm, z0);
      const cNorm = cMul(cTerm, z0);
      const delta = cAdd(complex(2, 0), cAdd(bNorm, cNorm));
      s11 = cDiv(cSub(bNorm, cNorm), delta);
      s21 = cDiv(complex(2, 0), delta);

      const num = cAdd(zL, bTerm);
      const den = cAdd(complex(1, 0), cMul(cTerm, zL));
      zIn = cAbs(den) > 1e-12 ? cDiv(num, den) : null;
      gammaIn = cDiv(cSub(num, cMul(z0, den)), cAdd(num, cMul(z0, den)));
    } else {
      zw =
        modeType === "TE"
          ? complex(0, (omega * MU_0) / alpha)
          : complex(0, -alpha / (omega * EPSILON_0));

      const alphaL = alpha * length_m;

      if (alphaL > 300) {
        // Asymptotic regime: cosh/sinh overflow avoided; S21 -> 0, tanh(alphaL) -> 1
        s21 = complex(0, 0);
        s11 = cDiv(cSub(zw, z0), cAdd(zw, z0));
        zIn = zw;
        gammaIn = s11;
      } else {
        const gammaL = complex(alphaL, 0);
        const A = cCosh(gammaL);
        const D = A;
        const sinhGL = cSinh(gammaL);
        const B = cMul(zw, sinhGL);
        const C = cDiv(sinhGL, zw);

        const bNorm = cDiv(B, z0);
        const cNorm = cMul(C, z0);
        const delta = cAdd(cAdd(A, bNorm), cAdd(cNorm, D));

        s11 = cDiv(cSub(cSub(cAdd(A, bNorm), cNorm), D), delta);
        s21 = cDiv(complex(2, 0), delta);

        const tanhGL = cTanh(gammaL);
        const num = cMul(zw, cAdd(zL, cMul(zw, tanhGL)));
        const den = cAdd(zw, cMul(zL, tanhGL));
        zIn = cAbs(den) > 1e-12 ? cDiv(num, den) : null;
        gammaIn = cDiv(cSub(num, cMul(z0, den)), cAdd(num, cMul(z0, den)));
      }
    }
  }

  const s11Mag = Math.min(1, cAbs(s11));
  const s21Mag = Math.min(1, cAbs(s21));
  const s11Db = magnitudeToDb(s11Mag);
  const s21Db = magnitudeToDb(s21Mag);

  const rawGammaMag = cAbs(gammaIn);
  const gammaMag = Math.min(1, Number.isFinite(rawGammaMag) ? rawGammaMag : 1);
  const gammaPhaseDeg = cArgDeg(gammaIn);

  const oneMinusGamma = 1 - gammaMag;
  const vswr =
    oneMinusGamma <= 1e-12
      ? VSWR_MAX_CLAMP
      : Math.min(VSWR_MAX_CLAMP, Math.max(1, (1 + gammaMag) / oneMinusGamma));

  const zNorm = zIn ? cDiv(zIn, z0) : null;

  return {
    f_GHz,
    isPropagating,
    isOperatingFreq,
    gammaPropagation,
    zw,
    s11,
    s21,
    s11Mag,
    s21Mag,
    s11Db,
    s21Db,
    zIn,
    zNorm,
    gammaIn,
    gammaMag,
    gammaPhaseDeg,
    vswr,
  };
}

/**
 * Generates an ordered 120-point frequency sweep across [0.5 * fc, 2.0 * fc]
 * (expanding if needed so the user's operating frequency f is always included).
 */
export function computeRfNetworkSweep(params: RfNetworkParams): RfNetworkSweepResult {
  const {
    mode,
    a_mm,
    b_mm,
    operatingFreqGHz,
    length_mm,
    z0_ohm,
    zL,
    pointCount = RF_SWEEP_POINT_COUNT,
  } = params;

  const fc_GHz = calculateCutoffFrequencyGHz(a_mm * 1e-3, b_mm * 1e-3, mode.m, mode.n);
  const length_m = Math.max(1e-6, length_mm) * 1e-3;
  const safeZ0 = Math.max(1, z0_ohm);

  const baseMin = 0.5 * fc_GHz;
  const baseMax = 2.0 * fc_GHz;
  const fMin = Math.min(baseMin, operatingFreqGHz);
  const fMax = Math.max(baseMax, operatingFreqGHz);

  const count = Math.max(2, pointCount);
  const freqs: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    freqs.push(fMin + t * (fMax - fMin));
  }

  // Ensure the exact operating frequency is present in the 120-point sweep.
  let closestIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < freqs.length; i++) {
    const diff = Math.abs(freqs[i] - operatingFreqGHz);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  freqs[closestIdx] = operatingFreqGHz;

  // Keep frequencies strictly non-decreasing after snapping closestIdx.
  freqs.sort((a, b) => a - b);

  let operatingIdx = freqs.findIndex((f) => f === operatingFreqGHz);
  if (operatingIdx === -1) {
    operatingIdx = 0;
  }

  const points: RfSweepPoint[] = freqs.map((f_GHz, idx) =>
    evaluateRfNetworkPoint({
      modeType: mode.type,
      fc_GHz,
      f_GHz,
      length_m,
      z0_ohm: safeZ0,
      zL,
      isOperatingFreq: idx === operatingIdx,
    })
  );

  return {
    modeId: mode.id,
    modeType: mode.type,
    fc_GHz,
    operatingFreqGHz,
    length_mm,
    z0_ohm: safeZ0,
    zL,
    points,
    operatingPoint: points[operatingIdx],
  };
}

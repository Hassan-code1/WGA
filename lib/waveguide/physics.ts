import { C_LIGHT, ETA_0 } from "./constants";
import type { ModeRecord, ModeType, PropagationStatus, WaveguideInput } from "./types";

/**
 * Computes the cutoff frequency in GHz for mode indices (m, n)
 * in an air-filled rectangular waveguide with dimensions in meters.
 */
export function calculateCutoffFrequencyGHz(
  a_m: number,
  b_m: number,
  m: number,
  n: number
): number {
  const fc_Hz = (C_LIGHT / 2) * Math.hypot(m / a_m, n / b_m);
  return fc_Hz / 1e9;
}

/**
 * Computes a complete ModeRecord with propagation constants and wave impedance.
 * Strictly marks modes with f_GHz <= fc_GHz as Evanescent with null parameters.
 */
export function computeModeRecord(
  id: string,
  type: ModeType,
  m: number,
  n: number,
  a_m: number,
  b_m: number,
  f_GHz: number,
  f_Hz: number
): ModeRecord {
  const fc_GHz = calculateCutoffFrequencyGHz(a_m, b_m, m, n);

  let status: PropagationStatus = "Evanescent";
  let beta: number | null = null;
  let vp: number | null = null;
  let vg: number | null = null;
  let impedance: number | null = null;

  if (f_GHz > fc_GHz) {
    const ratio = fc_GHz / f_GHz;
    const radicand = 1 - ratio * ratio;

    // Guard against IEEE-754 underflow when f_GHz is infinitesimally above fc_GHz.
    if (radicand > 0) {
      const factor = Math.sqrt(radicand);
      const k0 = (2 * Math.PI * f_Hz) / C_LIGHT;
      const computedBeta = k0 * factor;
      const computedVp = C_LIGHT / factor;
      const computedVg = C_LIGHT * factor;
      const computedImpedance = type === "TE" ? ETA_0 / factor : ETA_0 * factor;

      if (
        Number.isFinite(computedBeta) &&
        Number.isFinite(computedVp) &&
        Number.isFinite(computedVg) &&
        Number.isFinite(computedImpedance)
      ) {
        status = "Propagating";
        beta = computedBeta;
        vp = computedVp;
        vg = computedVg;
        impedance = computedImpedance;
      }
    }
  }

  return {
    id,
    type,
    m,
    n,
    fc_GHz,
    status,
    beta,
    vp,
    vg,
    impedance,
  };
}

/**
 * Formats mode identifier cleanly: TE10/TM11 for single-digit indices,
 * and comma-delimited TE1,10 / TE11,0 when m >= 10 or n >= 10 to prevent collisions.
 */
export function formatModeId(type: ModeType, m: number, n: number): string {
  return m >= 10 || n >= 10 ? `${type}${m},${n}` : `${type}${m}${n}`;
}

/**
 * Generates all valid TE and TM modes for 0 <= m <= m_max and 0 <= n <= n_max,
 * skipping (0, 0), restricting TM modes to m >= 1 && n >= 1, and enforcing uniqueness.
 */
export function generateModes(input: WaveguideInput): ModeRecord[] {
  const a_m = input.a_mm * 1e-3;
  const b_m = input.b_mm * 1e-3;
  const f_Hz = input.f_GHz * 1e9;

  const seenIds = new Set<string>();
  const modes: ModeRecord[] = [];

  for (let m = 0; m <= input.m_max; m++) {
    for (let n = 0; n <= input.n_max; n++) {
      if (m === 0 && n === 0) {
        continue;
      }

      const teId = formatModeId("TE", m, n);
      if (!seenIds.has(teId)) {
        seenIds.add(teId);
        modes.push(
          computeModeRecord(teId, "TE", m, n, a_m, b_m, input.f_GHz, f_Hz)
        );
      }

      if (m >= 1 && n >= 1) {
        const tmId = formatModeId("TM", m, n);
        if (!seenIds.has(tmId)) {
          seenIds.add(tmId);
          modes.push(
            computeModeRecord(tmId, "TM", m, n, a_m, b_m, input.f_GHz, f_Hz)
          );
        }
      }
    }
  }

  return modes;
}

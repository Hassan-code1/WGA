import { DEGENERACY_EPSILON } from "./constants";
import type { ModeRecord } from "./types";

/** Identifier for each stage in the 4-step RF waveguide engineering workflow. */
export type WorkflowStepId = "overview" | "explorer" | "field-patterns" | "rf-network";

export interface WorkflowStepMeta {
  id: WorkflowStepId;
  stepNumber: string;
  shortLabel: string;
  title: string;
  badge: string;
}

export const WORKFLOW_STEPS: readonly WorkflowStepMeta[] = [
  {
    id: "overview",
    stepNumber: "01",
    shortLabel: "Overview & Spectrum",
    title: "Overview & Spectrum",
    badge: "Cutoff Spectrum",
  },
  {
    id: "explorer",
    stepNumber: "02",
    shortLabel: "Mode Explorer & DSA",
    title: "Mode Explorer & DSA",
    badge: "Mode Explorer",
  },
  {
    id: "field-patterns",
    stepNumber: "03",
    shortLabel: "Field Patterns",
    title: "Field Patterns",
    badge: "Mode ID Lab",
  },
  {
    id: "rf-network",
    stepNumber: "04",
    shortLabel: "RF Network Lab",
    title: "RF Network Lab",
    badge: "S-Params, VSWR, Smith",
  },
] as const;

export type OperatingRegime =
  | "below-cutoff"
  | "single-mode"
  | "overmoded"
  | "degenerate-dominant";

export interface SingleModeBandwidthInfo {
  fc1: number | null;
  fc2: number | null;
  bandwidthGHz: number | null;
  regime: OperatingRegime;
  regimeLabel: string;
}

/**
 * Computes the single-mode operating window [fc1, fc2] from ascending cutoff-sorted modes.
 */
export function computeSingleModeBandwidth(
  sortedModes: readonly ModeRecord[],
  operatingFreqGHz: number
): SingleModeBandwidthInfo {
  if (sortedModes.length === 0) {
    return {
      fc1: null,
      fc2: null,
      bandwidthGHz: null,
      regime: "below-cutoff",
      regimeLabel: "No Modes",
    };
  }

  const fc1 = sortedModes[0].fc_GHz;

  // Check if the dominant mode itself is degenerate (e.g., square waveguide a = b where TE10 = TE01)
  if (sortedModes.length > 1 && Math.abs(sortedModes[1].fc_GHz - fc1) <= DEGENERACY_EPSILON) {
    const regime: OperatingRegime =
      operatingFreqGHz <= fc1 ? "below-cutoff" : "degenerate-dominant";
    return {
      fc1,
      fc2: fc1,
      bandwidthGHz: 0,
      regime,
      regimeLabel: operatingFreqGHz <= fc1 ? "Below Cutoff" : "Degenerate Dominant",
    };
  }

  const secondMode = sortedModes.find((mode) => mode.fc_GHz - fc1 > DEGENERACY_EPSILON) ?? null;
  const fc2 = secondMode ? secondMode.fc_GHz : null;
  const bandwidthGHz = fc2 !== null ? fc2 - fc1 : null;

  if (operatingFreqGHz <= fc1) {
    return {
      fc1,
      fc2,
      bandwidthGHz,
      regime: "below-cutoff",
      regimeLabel: "Below Cutoff",
    };
  }

  if (fc2 !== null && operatingFreqGHz >= fc2) {
    return {
      fc1,
      fc2,
      bandwidthGHz,
      regime: "overmoded",
      regimeLabel: "Overmoded",
    };
  }

  return {
    fc1,
    fc2,
    bandwidthGHz,
    regime: "single-mode",
    regimeLabel: "Single-Mode",
  };
}

/** Electromagnetic waveguide mode polarization family. */
export type ModeType = "TE" | "TM";

/** Propagation regime of a mode at the operating frequency. */
export type PropagationStatus = "Propagating" | "Evanescent";

/** Input parameters defining rectangular waveguide geometry, frequency, and mode bounds. */
export interface WaveguideInput {
  a_mm: number;
  b_mm: number;
  f_GHz: number;
  m_max: number;
  n_max: number;
}

/** Computed cutoff and propagation characteristics for a single TE or TM mode. */
export interface ModeRecord {
  id: string;
  type: ModeType;
  m: number;
  n: number;
  fc_GHz: number;
  status: PropagationStatus;
  beta: number | null;
  vp: number | null;
  vg: number | null;
  impedance: number | null;
}

/** Group of two or more modes sharing an effectively identical cutoff frequency. */
export interface DegenerateGroup {
  fc_GHz: number;
  modes: string[];
}

/** Runtime instrumentation metrics for the custom sorting pass. */
export interface AnalysisMetrics {
  sortAlgorithm: "Merge Sort";
  sortTimeMs: number;
  comparisons: number;
}

/** Complete waveguide modal analysis payload returned by the core analyzer. */
export interface AnalysisResult {
  input: WaveguideInput;
  modes: ModeRecord[];
  totalModes: number;
  teCount: number;
  tmCount: number;
  dominantMode: ModeRecord | null;
  firstFiveModes: ModeRecord[];
  degenerateGroups: DegenerateGroup[];
  propagatingCount: number;
  highestVpModes: ModeRecord[];
  lowestVgModes: ModeRecord[];
  metrics: AnalysisMetrics;
}

/** Standard rectangular waveguide preset configuration. */
export interface WaveguidePreset {
  id: string;
  name: string;
  band: string;
  a_mm: number;
  b_mm: number;
  f_GHz: number;
  description: string;
}

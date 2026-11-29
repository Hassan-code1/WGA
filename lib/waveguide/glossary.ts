/** Concise glossary entry for microwave and rectangular waveguide terminology. */
export interface RfGlossaryEntry {
  term: string;
  fullName: string;
  description: string;
  unit?: string;
}

const GLOSSARY_ENTRIES: readonly RfGlossaryEntry[] = [
  // Geometry & Media
  {
    term: "a",
    fullName: "Broad Wall Dimension (a)",
    description:
      "Wider internal cross-sectional width of the rectangular waveguide along the x-axis, governing horizontal half-wave variations m.",
    unit: "mm",
  },
  {
    term: "b",
    fullName: "Narrow Wall Dimension (b)",
    description:
      "Shorter internal cross-sectional height of the rectangular waveguide along the y-axis, governing vertical half-wave variations n.",
    unit: "mm",
  },
  {
    term: "f",
    fullName: "Operating Frequency (f)",
    description:
      "Excitation frequency applied to the waveguide relative to each mode's cutoff frequency fc.",
    unit: "GHz",
  },
  {
    term: "m",
    fullName: "Horizontal Mode Index (m)",
    description:
      "Integer number of half-wavelength standing-wave variations across the broad wall dimension a.",
    unit: "integer ≥ 0",
  },
  {
    term: "n",
    fullName: "Vertical Mode Index (n)",
    description:
      "Integer number of half-wavelength standing-wave variations across the narrow wall dimension b.",
    unit: "integer ≥ 0",
  },
  {
    term: "εr",
    fullName: "Relative Permittivity (εr)",
    description:
      "Dielectric constant of the internal medium relative to vacuum (εr = 1 for an air-filled guide).",
    unit: "dimensionless",
  },
  {
    term: "μr",
    fullName: "Relative Permeability (μr)",
    description:
      "Magnetic permeability of the internal medium relative to vacuum (μr = 1 for an air-filled guide).",
    unit: "dimensionless",
  },
  {
    term: "L",
    fullName: "Waveguide Section Length (L)",
    description:
      "Axial physical length of the two-port rectangular waveguide section along the propagation axis z.",
    unit: "mm",
  },

  // Modes & Cutoff
  {
    term: "TE",
    fullName: "Transverse Electric (TE)",
    description:
      "Mode family with zero longitudinal electric field (Ez = 0); all electric field vectors lie in the transverse xy-plane.",
  },
  {
    term: "TM",
    fullName: "Transverse Magnetic (TM)",
    description:
      "Mode family with zero longitudinal magnetic field (Hz = 0); requires m ≥ 1 and n ≥ 1 to satisfy wall boundaries.",
  },
  {
    term: "fc",
    fullName: "Cutoff Frequency (fc)",
    description:
      "Minimum frequency required for a given mode to propagate down the waveguide without exponential attenuation.",
    unit: "GHz",
  },
  {
    term: "Dominant Mode",
    fullName: "Dominant Mode",
    description:
      "Valid waveguide mode with the lowest cutoff frequency (TE10 when a ≥ b), excited first as frequency rises.",
  },
  {
    term: "Propagating",
    fullName: "Propagating Regime (f > fc)",
    description:
      "Active state above cutoff where electromagnetic energy travels along the guide with real phase constant β.",
  },
  {
    term: "Evanescent",
    fullName: "Evanescent Regime (f ≤ fc)",
    description:
      "Cut-off state where fields decay exponentially along z at rate α with zero net real power transfer.",
  },
  {
    term: "Degenerate",
    fullName: "Degenerate Modes",
    description:
      "Distinct TE or TM modes sharing the exact same cutoff frequency fc (e.g., TEmn/TMmn or TE20/TE01 when a = 2b).",
  },
  {
    term: "Single-Mode Band",
    fullName: "Single-Mode Bandwidth [fc1, fc2]",
    description:
      "Frequency window between the dominant cutoff fc1 and second mode cutoff fc2 where only one mode propagates.",
    unit: "GHz",
  },
  {
    term: "Overmoded",
    fullName: "Overmoded Regime",
    description:
      "Operating condition above higher-order cutoffs where multiple waveguide modes propagate simultaneously.",
  },

  // Propagation & RF Network
  {
    term: "β",
    fullName: "Phase Constant (β)",
    description:
      "Spatial phase shift per unit length along the waveguide axis for a propagating mode (f > fc).",
    unit: "rad/m",
  },
  {
    term: "α",
    fullName: "Attenuation Constant (α)",
    description:
      "Exponential field decay rate per unit length along the waveguide axis below cutoff (f < fc).",
    unit: "Np/m",
  },
  {
    term: "vp",
    fullName: "Phase Velocity (vp)",
    description:
      "Speed at which constant-phase wavefronts advance down the guide (vp = c / R > c in air-filled guides).",
    unit: "m/s",
  },
  {
    term: "vg",
    fullName: "Group Velocity (vg)",
    description:
      "Speed at which signal modulation and electromagnetic energy propagate down the guide (vg = c · R < c).",
    unit: "m/s",
  },
  {
    term: "λg",
    fullName: "Guide Wavelength (λg)",
    description:
      "Axial spatial period of a propagating mode inside the waveguide (2π / β, longer than free-space λ0).",
    unit: "mm",
  },
  {
    term: "Z_TE",
    fullName: "TE Wave Impedance (Z_TE)",
    description:
      "Ratio of transverse electric to magnetic field amplitude for a propagating TE mode (η0 / R > η0).",
    unit: "Ω",
  },
  {
    term: "Z_TM",
    fullName: "TM Wave Impedance (Z_TM)",
    description:
      "Ratio of transverse electric to magnetic field amplitude for a propagating TM mode (η0 · R < η0).",
    unit: "Ω",
  },
  {
    term: "Z",
    fullName: "Mode Wave Impedance (Z_TE / Z_TM)",
    description:
      "Transverse E/H field impedance of a propagating mode: η0 / R for TE modes and η0 · R for TM modes.",
    unit: "Ω",
  },
  {
    term: "η0",
    fullName: "Free-Space Intrinsic Impedance (η0)",
    description:
      "Characteristic wave impedance of vacuum / air, equal to √(μ0 / ε0) ≈ 376.73 Ω.",
    unit: "Ω",
  },
  {
    term: "S11",
    fullName: "Input Reflection Coefficient (S11)",
    description:
      "Ratio of reflected to incident wave amplitude at Port 1, measuring Return Loss and port impedance mismatch.",
    unit: "dB / linear",
  },
  {
    term: "S21",
    fullName: "Forward Transmission Coefficient (S21)",
    description:
      "Ratio of transmitted wave at Port 2 to incident wave at Port 1, measuring Insertion Loss and passband.",
    unit: "dB / linear",
  },
  {
    term: "Γ",
    fullName: "Reflection Coefficient (Γ)",
    description:
      "Complex ratio of reflected to incident voltage wave at the input plane, mapped onto the Smith Chart unit disk.",
    unit: "complex (dimensionless)",
  },
  {
    term: "VSWR",
    fullName: "Voltage Standing Wave Ratio (VSWR)",
    description:
      "Ratio of maximum to minimum standing-wave voltage magnitude along the guide; 1:1 indicates a perfect match.",
    unit: "ratio (≥ 1)",
  },
  {
    term: "Z0",
    fullName: "Port Reference Impedance (Z0)",
    description:
      "Normalization impedance at the two VNA ports used as the Smith Chart center (1 + j0) and S-parameter reference.",
    unit: "Ω",
  },
  {
    term: "ZL",
    fullName: "Load Termination Impedance (ZL)",
    description:
      "Complex load impedance RL + jXL terminating Port 2 of the waveguide section.",
    unit: "Ω",
  },
];

const ALIAS_MAP: Record<string, string> = {
  er: "εr",
  eps_r: "εr",
  ur: "μr",
  mu_r: "μr",
  beta: "β",
  alpha: "α",
  lambda_g: "λg",
  lambdag: "λg",
  gamma: "Γ",
  gamma_in: "Γ",
  "Γin": "Γ",
  eta0: "η0",
  z0: "Z0",
  "Z₀": "Z0",
  zl: "ZL",
  z_l: "ZL",
  "Z_L": "ZL",
  s11: "S11",
  "S₁₁": "S11",
  s21: "S21",
  "S₂₁": "S21",
  vswr: "VSWR",
  te: "TE",
  tm: "TM",
  zw: "Z",
  z_w: "Z",
  "dominant mode": "Dominant Mode",
  propagating: "Propagating",
  evanescent: "Evanescent",
  degenerate: "Degenerate",
  "single-mode band": "Single-Mode Band",
  overmoded: "Overmoded",
};

const GLOSSARY_BY_TERM = new Map<string, RfGlossaryEntry>(
  GLOSSARY_ENTRIES.map((entry) => [entry.term, entry])
);

/** Looks up a microwave/waveguide glossary entry by canonical key or common alias. */
export function lookupRfTerm(term: string): RfGlossaryEntry | null {
  const direct = GLOSSARY_BY_TERM.get(term);
  if (direct) {
    return direct;
  }
  const alias = ALIAS_MAP[term] ?? ALIAS_MAP[term.toLowerCase()];
  if (alias) {
    return GLOSSARY_BY_TERM.get(alias) ?? null;
  }
  return null;
}

export { GLOSSARY_ENTRIES };

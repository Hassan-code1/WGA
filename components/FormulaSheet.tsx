"use client";

import { BookOpen } from "lucide-react";
import { memo } from "react";
import { RfTerm } from "@/components/RfTerm";

function Frac({
  num,
  den,
}: {
  num: React.ReactNode;
  den: React.ReactNode;
}) {
  return (
    <span className="mx-0.5 inline-flex flex-col items-center align-middle leading-[1.08]">
      <span className="border-b border-current/65 px-1 pb-[1px] text-[0.88em]">{num}</span>
      <span className="px-1 pt-[1px] text-[0.88em]">{den}</span>
    </span>
  );
}

interface SymbolLegendItem {
  symbol: React.ReactNode;
  termKey?: string;
  label: string;
  unit: string;
}

const SYMBOL_LEGEND: readonly SymbolLegendItem[] = [
  { symbol: "c", label: "Speed of light", unit: "2.9979×10⁸ m/s" },
  {
    symbol: (
      <>
        η<sub>0</sub>
      </>
    ),
    termKey: "η0",
    label: "Intrinsic impedance",
    unit: "376.73 Ω",
  },
  { symbol: "a", termKey: "a", label: "Broad wall", unit: "mm / m" },
  { symbol: "b", termKey: "b", label: "Narrow wall", unit: "mm / m" },
  { symbol: "f", termKey: "f", label: "Operating freq.", unit: "GHz / Hz" },
  {
    symbol: (
      <>
        f<sub>c</sub>
      </>
    ),
    termKey: "fc",
    label: "Cutoff freq.",
    unit: "GHz / Hz",
  },
  { symbol: "β", termKey: "β", label: "Phase constant", unit: "rad/m" },
  { symbol: "α", termKey: "α", label: "Attenuation const.", unit: "Np/m" },
  {
    symbol: (
      <>
        v<sub>p</sub>
      </>
    ),
    termKey: "vp",
    label: "Phase velocity",
    unit: "m/s",
  },
  {
    symbol: (
      <>
        v<sub>g</sub>
      </>
    ),
    termKey: "vg",
    label: "Group velocity",
    unit: "m/s",
  },
  {
    symbol: (
      <>
        λ<sub>g</sub>
      </>
    ),
    termKey: "λg",
    label: "Guide wavelength",
    unit: "m / mm",
  },
  {
    symbol: (
      <>
        Z<sub>TE</sub>
      </>
    ),
    termKey: "Z_TE",
    label: "TE wave impedance",
    unit: "Ω",
  },
  {
    symbol: (
      <>
        Z<sub>TM</sub>
      </>
    ),
    termKey: "Z_TM",
    label: "TM wave impedance",
    unit: "Ω",
  },
  {
    symbol: (
      <>
        Γ<sub>in</sub>
      </>
    ),
    termKey: "Γ",
    label: "Input reflection",
    unit: "dimensionless",
  },
  {
    symbol: "VSWR",
    termKey: "VSWR",
    label: "Standing wave ratio",
    unit: "ratio (≥ 1)",
  },
];

/**
 * Technical CAD-style reference sheet presenting rectangular waveguide cutoff,
 * propagation, wave impedance, and 2-port RF network equations with SI units.
 */
export const FormulaSheet = memo(function FormulaSheet() {
  return (
    <section
      aria-label="Engineering Formula Reference"
      className="print-surface print-break-avoid overflow-hidden rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-crisp)] bg-[var(--toolbar-bg)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            WAVEGUIDE EQUATIONS &amp; CONSTANTS — AIR-FILLED RECTANGULAR GUIDE{" "}
            <span className="normal-case font-mono font-medium text-[var(--text-secondary)]">
              (
              <RfTerm term="εr">
                ε<sub>r</sub>
              </RfTerm>{" "}
              = 1,{" "}
              <RfTerm term="μr">
                μ<sub>r</sub>
              </RfTerm>{" "}
              = 1)
            </span>
          </h2>
        </div>

        <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          SI Analytical Reference
        </span>
      </div>

      {/* 2-Column Equation Grid */}
      <div className="grid grid-cols-1 gap-px bg-[var(--border-crisp)] md:grid-cols-2">
        {/* 1. Cutoff & Mode Conditions */}
        <article className="print-surface print-break-avoid bg-[var(--bg-surface)] p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
            1. Cutoff &amp; Mode Conditions
          </h3>
          <dl className="mt-2.5 space-y-2.5 text-xs">
            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="fc">Cutoff Frequency</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  f<sub>c,mn</sub> = <Frac num="c" den="2" /> · √((
                  <Frac num="m" den="a" />
                  )² + (
                  <Frac num="n" den="b" />
                  )²)
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">[GHz]</span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                Valid Mode Indices
              </dt>
              <dd className="mt-1 font-mono text-[12px] text-[var(--text-primary)]">
                <RfTerm term="TE">
                  TE<sub>mn</sub>
                </RfTerm>
                : (m, n) ≠ (0, 0) &nbsp;·&nbsp;{" "}
                <RfTerm term="TM">
                  TM<sub>mn</sub>
                </RfTerm>
                : m ≥ 1, n ≥ 1
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                Radical Factor &amp; Regime
              </dt>
              <dd className="mt-1 space-y-0.5 font-mono text-[12px] text-[var(--text-primary)]">
                <div>
                  R = √(1 − (
                  <Frac
                    num={
                      <>
                        f<sub>c</sub>
                      </>
                    }
                    den="f"
                  />
                  )²)
                </div>
                <div className="font-sans text-[11px] text-[var(--text-secondary)]">
                  <RfTerm term="Propagating" /> when <code className="font-mono">f &gt; fc</code>
                  ; <RfTerm term="Evanescent" /> when <code className="font-mono">f ≤ fc</code>
                </div>
              </dd>
            </div>
          </dl>
        </article>

        {/* 2. Propagation Constants & Velocities */}
        <article className="print-surface print-break-avoid bg-[var(--bg-surface)] p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
            2. Propagation Constants &amp; Velocities
          </h3>
          <dl className="mt-2.5 space-y-2.5 text-xs">
            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                Free-Space Wavenumber
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  k<sub>0</sub> = <Frac num="2πf" den="c" />
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                  [rad/m]
                </span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="β">Phase Constant</RfTerm> &amp;{" "}
                <RfTerm term="λg">Guide Wavelength</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  β = k<sub>0</sub> · R &nbsp;[rad/m] &nbsp;|&nbsp; λ<sub>g</sub> ={" "}
                  <Frac num="2π" den="β" /> &nbsp;[m]
                </span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="α">Attenuation Constant</RfTerm> (f &lt; f<sub>c</sub>)
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  α = √((
                  <Frac
                    num={
                      <>
                        2πf<sub>c</sub>
                      </>
                    }
                    den="c"
                  />
                  )² − (
                  <Frac num="2πf" den="c" />
                  )²)
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                  [Np/m]
                </span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="vp">Phase Velocity</RfTerm> &amp;{" "}
                <RfTerm term="vg">Group Velocity</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  v<sub>p</sub> = <Frac num="c" den="R" /> &nbsp;|&nbsp; v<sub>g</sub> = c · R
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                  [m/s] (v<sub>p</sub>·v<sub>g</sub> = c²)
                </span>
              </dd>
            </div>
          </dl>
        </article>

        {/* 3. Wave Impedances */}
        <article className="print-surface print-break-avoid bg-[var(--bg-surface)] p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
            3. Wave Impedances
          </h3>
          <dl className="mt-2.5 space-y-2.5 text-xs">
            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="η0">Intrinsic Impedance of Free Space</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  η<sub>0</sub> = √(
                  <Frac
                    num={
                      <>
                        μ<sub>0</sub>
                      </>
                    }
                    den={
                      <>
                        ε<sub>0</sub>
                      </>
                    }
                  />
                  ) ≈ 376.73 Ω
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">[Ω]</span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="Z_TE">TE Wave Impedance</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  Z<sub>TE</sub> ={" "}
                  <Frac
                    num={
                      <>
                        η<sub>0</sub>
                      </>
                    }
                    den="R"
                  />
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">[Ω]</span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="Z_TM">TM Wave Impedance</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  Z<sub>TM</sub> = η<sub>0</sub> · R
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">[Ω]</span>
              </dd>
            </div>
          </dl>
        </article>

        {/* 4. RF Network & Matching */}
        <article className="print-surface print-break-avoid bg-[var(--bg-surface)] p-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
            4. RF Network &amp; Matching (2-Port Section of Length{" "}
            <RfTerm term="L">L</RfTerm>)
          </h3>
          <dl className="mt-2.5 space-y-2.5 text-xs">
            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="Γ">Input Reflection Coefficient</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  Γ<sub>in</sub> ={" "}
                  <Frac
                    num={
                      <>
                        Z<sub>in</sub> − Z<sub>0</sub>
                      </>
                    }
                    den={
                      <>
                        Z<sub>in</sub> + Z<sub>0</sub>
                      </>
                    }
                  />
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                  (dimensionless)
                </span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="VSWR">Standing Wave Ratio</RfTerm>
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  VSWR ={" "}
                  <Frac
                    num={
                      <>
                        1 + |Γ<sub>in</sub>|
                      </>
                    }
                    den={
                      <>
                        1 − |Γ<sub>in</sub>|
                      </>
                    }
                  />
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                  (dimensionless, ≥ 1)
                </span>
              </dd>
            </div>

            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/60 px-3 py-2">
              <dt className="text-[11px] font-medium text-[var(--text-secondary)]">
                <RfTerm term="S11">S-Parameters</RfTerm> (dB)
              </dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] font-semibold tabular-nums text-[var(--text-primary)]">
                <span>
                  S<sub>ij</sub> (dB) = 20 · log<sub>10</sub>(|S<sub>ij</sub>|)
                </span>
                <span className="text-[11px] font-normal text-[var(--text-secondary)]">[dB]</span>
              </dd>
            </div>
          </dl>
        </article>
      </div>

      {/* Variable & Unit Legend Strip */}
      <div className="border-t border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/65 px-4 py-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
          Symbol &amp; SI Unit Legend
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] sm:grid-cols-3 lg:grid-cols-5">
          {SYMBOL_LEGEND.map((item, idx) => (
            <div key={idx} className="flex items-baseline justify-between gap-1.5 truncate">
              <dt className="flex items-baseline gap-1.5 truncate">
                <span className="font-mono font-bold text-[var(--text-primary)]">
                  {item.termKey ? (
                    <RfTerm term={item.termKey}>{item.symbol}</RfTerm>
                  ) : (
                    item.symbol
                  )}
                </span>
                <span className="truncate text-[var(--text-secondary)]">{item.label}</span>
              </dt>
              <dd className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--accent)]">
                {item.unit}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
});

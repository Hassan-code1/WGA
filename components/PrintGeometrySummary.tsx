import { BrandLogo } from "@/components/BrandLogo";
import { computeSingleModeBandwidth } from "@/lib/waveguide/workflow";
import type { AnalysisResult } from "@/lib/waveguide/types";

interface PrintGeometrySummaryProps {
  result: AnalysisResult;
  activePresetId: string;
}

/**
 * Print-only Geometry Summary block rendered at the top of the unified Light-Theme
 * engineering report when the user prints or exports to PDF.
 */
export function PrintGeometrySummary({ result, activePresetId }: PrintGeometrySummaryProps) {
  const bw = computeSingleModeBandwidth(result.modes, result.input.f_GHz);

  return (
    <section
      aria-label="Report Geometry Summary"
      className="hidden print:block print-surface print-break-avoid rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-crisp)] pb-3">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="h-8 w-8 border border-[var(--border-crisp)]" />
          <div>
            <h2 className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              wvmodule — Waveguide Analysis Report
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Geometry &amp; Operating Sweep Summary · Air-filled rectangular waveguide (εᵣ = 1, μᵣ = 1) ·{" "}
              {activePresetId ? `Preset: ${activePresetId}` : "Custom Dimensions"}
            </p>
          </div>
        </div>
        <span className="rounded border border-[var(--border-crisp)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
          {bw.regimeLabel}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-4 gap-3 font-mono text-xs tabular-nums">
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            Dimensions (a × b)
          </dt>
          <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
            {result.input.a_mm} × {result.input.b_mm} mm
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            Operating Freq (f)
          </dt>
          <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
            {result.input.f_GHz} GHz
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            Mode Bounds
          </dt>
          <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
            m ≤ {result.input.m_max}, n ≤ {result.input.n_max} ({result.totalModes} modes)
          </dd>
        </div>
        <div>
          <dt className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            Single-Mode Band
          </dt>
          <dd className="mt-0.5 font-semibold text-[var(--text-primary)]">
            {bw.fc1 !== null && bw.fc2 !== null
              ? `[${bw.fc1.toFixed(2)}, ${bw.fc2.toFixed(2)}] GHz`
              : bw.fc1 !== null
                ? `[${bw.fc1.toFixed(2)}, —] GHz`
                : "—"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

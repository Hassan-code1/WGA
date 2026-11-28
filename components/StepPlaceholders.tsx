"use client";

import { Compass, Layers, Radio } from "lucide-react";
import { computeSingleModeBandwidth } from "@/lib/waveguide/workflow";
import type { AnalysisResult, ModeRecord } from "@/lib/waveguide/types";

interface RfNetworkLabPlaceholderProps {
  result: AnalysisResult;
  selectedMode: ModeRecord | null;
}

/**
 * Step 4 placeholder container prepared for RfNetworkLab.tsx (S-Parameters, VSWR, Smith Chart).
 */
export function RfNetworkLabPlaceholder({
  result,
  selectedMode,
}: RfNetworkLabPlaceholderProps) {
  const referenceMode = selectedMode ?? result.dominantMode;
  const bw = computeSingleModeBandwidth(result.modes, result.input.f_GHz);

  return (
    <section
      aria-label="RF Network Lab"
      className="no-print space-y-4 rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-col gap-2 border-b border-[var(--border-crisp)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-crisp)]"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              Step 4 · RF Network Lab (S-Params, VSWR, Smith)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Two-Port Scattering, Standing-Wave Ratio &amp; Complex Impedance Matching Container
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-1 font-mono text-[11px] font-semibold text-[var(--accent)]">
          <Layers className="h-3.5 w-3.5" />
          <span>Ready for RfNetworkLab.tsx</span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Port Reference Mode</span>
          </div>
          <p className="mt-2 font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
            {referenceMode ? referenceMode.id : "—"} @ {result.input.f_GHz} GHz
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            Z₀ ={" "}
            {referenceMode?.impedance !== null && referenceMode?.impedance !== undefined
              ? `${referenceMode.impedance.toFixed(2)} Ω`
              : "Evanescent"}
          </p>
        </div>

        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60 p-4">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            S₁₁ / S₂₁ &amp; VSWR Sweep
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            Reserved for reflection/transmission magnitude, return loss (dB), and waveguide section
            phase delay over{" "}
            <span className="font-mono text-[var(--text-primary)]">
              {bw.fc1 !== null && bw.fc2 !== null
                ? `[${bw.fc1.toFixed(2)}, ${bw.fc2.toFixed(2)}] GHz`
                : "computed sweep"}
            </span>
            .
          </p>
        </div>

        <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-2)]/60 p-4">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            Interactive Smith Chart
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            Reserved for normalized impedance{" "}
            <code className="font-mono text-[var(--text-primary)]">z = Z_L / Z_g</code> mapping,
            constant-VSWR circles, and stub/iris matching overlays.
          </p>
        </div>
      </div>
    </section>
  );
}

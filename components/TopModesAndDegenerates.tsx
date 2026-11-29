import { Layers, ListOrdered } from "lucide-react";
import { memo } from "react";
import { RfTerm } from "@/components/RfTerm";
import type { AnalysisResult } from "@/lib/waveguide/types";

interface TopModesAndDegeneratesProps {
  result: AnalysisResult;
}

/** Displays the first 5 modes in ascending cutoff order alongside degenerate mode clusters. */
export const TopModesAndDegenerates = memo(function TopModesAndDegenerates({
  result,
}: TopModesAndDegeneratesProps) {
  return (
    <section
      aria-label="Lowest Cutoff Modes and Degeneracies"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      <article className="print-surface print-break-avoid rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ListOrdered className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              First 5 Modes (Ascending <RfTerm term="fc" />)
            </h2>
          </div>
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            Top {result.firstFiveModes.length} of {result.totalModes}
          </span>
        </div>

        <ul className="mt-4 divide-y divide-[var(--border-crisp)]">
          {result.firstFiveModes.map((mode, idx) => {
            const isPropagating = mode.status === "Propagating";
            return (
              <li
                key={mode.id}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                    #{idx + 1}
                  </span>
                  <span className="font-mono font-bold text-[var(--text-primary)]">
                    {mode.id}
                  </span>
                  <span className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                    <RfTerm term={mode.type} />
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                    {mode.fc_GHz.toFixed(4)} GHz
                  </span>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[11px] font-semibold"
                    style={{
                      backgroundColor: isPropagating ? "var(--prop-bg)" : "var(--evan-bg)",
                      color: isPropagating ? "var(--prop-text)" : "var(--evan-text)",
                    }}
                  >
                    <RfTerm term={mode.status} />
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </article>

      <article className="print-surface print-break-avoid rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--accent)]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
              <RfTerm term="Degenerate" /> Mode Clusters
            </h2>
          </div>
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {result.degenerateGroups.length} group(s)
          </span>
        </div>

        {result.degenerateGroups.length === 0 ? (
          <p className="mt-4 rounded-md border border-dashed border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
            No degenerate mode clusters detected within{" "}
            <span className="font-mono">ε = 10⁻⁴ GHz</span>.
          </p>
        ) : (
          <div className="print-expand mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
            {result.degenerateGroups.map((group) => (
              <div
                key={`${group.fc_GHz}-${group.modes.join("-")}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {group.modes.map((modeId) => (
                    <span
                      key={modeId}
                      className="rounded px-2 py-0.5 font-mono text-xs font-semibold"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {modeId}
                    </span>
                  ))}
                </div>
                <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                  <RfTerm term="fc" /> ≈ {group.fc_GHz.toFixed(4)} GHz
                </span>
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
});

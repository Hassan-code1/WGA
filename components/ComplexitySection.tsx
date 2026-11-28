"use client";

import { ChevronDown, ChevronUp, Cpu } from "lucide-react";
import { memo, useState } from "react";
import type { AnalysisMetrics } from "@/lib/waveguide/types";

interface ComplexitySectionProps {
  totalModes: number;
  metrics: AnalysisMetrics;
}

/** Collapsible algorithmic complexity breakdown paired with live Merge Sort runtime telemetry. */
export const ComplexitySection = memo(function ComplexitySection({
  totalModes,
  metrics,
}: ComplexitySectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <section
      aria-label="Algorithmic Complexity and Runtime Metrics"
      className="print-surface print-break-avoid rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)]"
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="flex w-full flex-col gap-2 rounded-lg p-4 text-left transition-colors duration-150 hover:bg-[var(--bg-surface-2)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Data Structures &amp; Algorithmic Telemetry
          </h2>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="rounded border border-[var(--border-crisp)] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {metrics.sortAlgorithm}: {totalModes} modes · {metrics.sortTimeMs.toFixed(2)} ms ·{" "}
            {metrics.comparisons.toLocaleString()} comparisons
          </div>

          <span className="no-print inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
            <span>{isExpanded ? "Hide" : "Inspect"}</span>
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
        </div>
      </button>

      <div
        className={`${
          isExpanded ? "grid" : "hidden print:grid"
        } grid-cols-1 gap-4 border-t border-[var(--border-crisp)] p-5 md:grid-cols-3`}
      >
          <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Custom Merge Sort
              </h3>
              <span className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                O(N log N)
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Divides the generated <code className="font-mono text-[var(--text-primary)]">ModeRecord[]</code>{" "}
              array recursively and merges using <code className="font-mono text-[var(--text-primary)]">&lt;=</code>{" "}
              on <code className="font-mono text-[var(--text-primary)]">fc_GHz</code>. Preserves stability so{" "}
              <code className="font-mono text-[var(--text-primary)]">TEmn</code> always precedes{" "}
              <code className="font-mono text-[var(--text-primary)]">TMmn</code> using{" "}
              <code className="font-mono text-[var(--text-primary)]">O(N)</code> auxiliary space.
            </p>
          </div>

          <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Binary Search Queries
              </h3>
              <span className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                O(log N)
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              <code className="font-mono text-[var(--text-primary)]">lowerBoundFc</code> and{" "}
              <code className="font-mono text-[var(--text-primary)]">upperBoundFc</code> locate cutoff boundaries
              in <code className="font-mono text-[var(--text-primary)]">O(log N)</code> steps over the sorted
              array, supporting <code className="font-mono text-[var(--text-primary)]">fc &lt; f</code> and{" "}
              <code className="font-mono text-[var(--text-primary)]">[f_low, f_high]</code> queries in{" "}
              <code className="font-mono text-[var(--text-primary)]">O(log N + k)</code> time.
            </p>
          </div>

          <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                Degeneracy &amp; Name Scan
              </h3>
              <span className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                O(N)
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Degenerate clusters are grouped in a single linear pass where consecutive{" "}
              <code className="font-mono text-[var(--text-primary)]">|fc_j − fc_i| ≤ 10⁻⁴ GHz</code>. Exact mode
              lookup normalizes input (<code className="font-mono text-[var(--text-primary)]">TE10</code>) via
              linear scan.
            </p>
          </div>
        </div>
    </section>
  );
});

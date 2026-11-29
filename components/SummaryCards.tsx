"use client";

import { Activity, ArrowDown, ArrowUp, Check, Copy, Radio, RotateCcw } from "lucide-react";
import { memo, useState } from "react";
import { RfTerm } from "@/components/RfTerm";
import type { AnalysisResult } from "@/lib/waveguide/types";

interface SummaryCardsProps {
  result: AnalysisResult;
  onLoadDefaultPreset: () => void;
}

function formatSci(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toExponential(4)} m/s`;
}

/** Vertical CST-style telemetry rail displaying the 4 key propagation readouts. */
export const SummaryCards = memo(function SummaryCards({
  result,
  onLoadDefaultPreset,
}: SummaryCardsProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const dominant = result.dominantMode;
  const highestVpValue = result.highestVpModes[0]?.vp ?? null;
  const lowestVgValue = result.lowestVgModes[0]?.vg ?? null;

  function copyValue(key: string, text: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1400);
    });
  }

  return (
    <section
      data-tour="summary-cards"
      aria-label="Key Propagation Metrics"
      className="print-surface print-break-avoid flex h-full flex-col divide-y divide-[var(--border-crisp)]"
    >
      {/* 1. Dominant Mode */}
      <article className="flex flex-1 flex-col justify-center border-l-[3px] border-l-[var(--accent)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            <RfTerm term="Dominant Mode" />
          </span>
          <Radio className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
              {dominant ? dominant.id : "—"}
            </span>
            {dominant && (
              <button
                type="button"
                onClick={() =>
                  copyValue(
                    "dominant",
                    `${dominant.id} (fc = ${dominant.fc_GHz.toFixed(4)} GHz, ${dominant.status})`
                  )
                }
                aria-label="Copy dominant mode details"
                title="Copy dominant mode"
                className="no-print rounded p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
              >
                {copiedKey === "dominant" ? (
                  <Check className="h-3.5 w-3.5 text-[var(--prop-text)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          {dominant && (
            <span
              className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
              style={{
                backgroundColor:
                  dominant.status === "Propagating" ? "var(--prop-bg)" : "var(--evan-bg)",
                color:
                  dominant.status === "Propagating" ? "var(--prop-text)" : "var(--evan-text)",
              }}
            >
              <RfTerm term={dominant.status} />
            </span>
          )}
        </div>

        <p className="mt-1 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
          <RfTerm term="fc">
            f<sub>c</sub>
          </RfTerm>{" "}
          = {dominant ? `${dominant.fc_GHz.toFixed(4)} GHz` : "—"}
        </p>
      </article>

      {/* 2. Propagating Modes */}
      <article
        className={`flex flex-1 flex-col justify-center border-l-[3px] px-4 py-3 ${
          result.propagatingCount > 0 ? "border-l-[var(--prop)]" : "border-l-[var(--warn)]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            <RfTerm term="Propagating" /> Modes
          </span>
          <Activity
            className="h-3.5 w-3.5 shrink-0"
            style={{
              color: result.propagatingCount > 0 ? "var(--prop-text)" : "var(--warn)",
            }}
          />
        </div>

        <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
          {result.propagatingCount}{" "}
          <span className="text-xs font-normal text-[var(--text-secondary)]">
            / {result.totalModes}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {result.teCount} <RfTerm term="TE" /> · {result.tmCount} <RfTerm term="TM" />
          </p>
          {result.propagatingCount === 0 && (
            <button
              type="button"
              onClick={onLoadDefaultPreset}
              className="no-print inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)] transition-colors duration-150 hover:border-[var(--accent)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Load WR-90</span>
            </button>
          )}
        </div>
      </article>

      {/* 3. Highest Phase Velocity (vp) */}
      <article className="flex flex-1 flex-col justify-center border-l-[3px] border-l-[var(--accent)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Highest Phase Velocity (
            <RfTerm term="vp">
              v<sub>p</sub>
            </RfTerm>
            )
          </span>
          <ArrowUp className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
            {formatSci(highestVpValue)}
          </span>
          {highestVpValue !== null && (
            <button
              type="button"
              onClick={() => copyValue("vp", formatSci(highestVpValue))}
              aria-label="Copy highest phase velocity"
              title="Copy vp"
              className="no-print rounded p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
            >
              {copiedKey === "vp" ? (
                <Check className="h-3.5 w-3.5 text-[var(--prop-text)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="mt-1 flex flex-wrap gap-1">
          {result.highestVpModes.length > 0 ? (
            result.highestVpModes.map((mode) => (
              <span
                key={mode.id}
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {mode.id}
              </span>
            ))
          ) : (
            <span className="text-[11px] text-[var(--text-secondary)]">
              No propagating modes (f ≤ fc₁₀)
            </span>
          )}
        </div>
      </article>

      {/* 4. Lowest Group Velocity (vg) */}
      <article className="flex flex-1 flex-col justify-center border-l-[3px] border-l-[var(--evan)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Lowest Group Velocity (
            <RfTerm term="vg">
              v<sub>g</sub>
            </RfTerm>
            )
          </span>
          <ArrowDown className="h-3.5 w-3.5 shrink-0 text-[var(--evan-text)]" />
        </div>

        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
            {formatSci(lowestVgValue)}
          </span>
          {lowestVgValue !== null && (
            <button
              type="button"
              onClick={() => copyValue("vg", formatSci(lowestVgValue))}
              aria-label="Copy lowest group velocity"
              title="Copy vg"
              className="no-print rounded p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
            >
              {copiedKey === "vg" ? (
                <Check className="h-3.5 w-3.5 text-[var(--prop-text)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="mt-1 flex flex-wrap gap-1">
          {result.lowestVgModes.length > 0 ? (
            result.lowestVgModes.map((mode) => (
              <span
                key={mode.id}
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                style={{
                  backgroundColor: "var(--evan-bg)",
                  color: "var(--evan-text)",
                }}
              >
                {mode.id}
              </span>
            ))
          ) : (
            <span className="text-[11px] text-[var(--text-secondary)]">
              No propagating modes (f ≤ fc₁₀)
            </span>
          )}
        </div>
      </article>
    </section>
  );
});

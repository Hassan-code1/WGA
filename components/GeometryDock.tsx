"use client";

import { Activity, ChevronDown, ChevronUp, Radio, SlidersHorizontal } from "lucide-react";
import { memo, useMemo } from "react";
import { InputForm, type PresetSyncSignal } from "@/components/InputForm";
import { RfTerm } from "@/components/RfTerm";
import { computeSingleModeBandwidth } from "@/lib/waveguide/workflow";
import type { AnalysisResult, WaveguideInput } from "@/lib/waveguide/types";

interface GeometryDockProps {
  initialInput: WaveguideInput;
  result: AnalysisResult | null;
  isLoading: boolean;
  presetSync: PresetSyncSignal | null;
  isMobileExpanded: boolean;
  onToggleMobileExpanded: () => void;
  onCustomEdit: () => void;
  onAnalyze: (input: WaveguideInput) => void;
}

/**
 * Persistent Geometry Control Dock: left sidebar on desktop (lg:w-80) and
 * collapsible top drawer on mobile, pairing InputForm with Live Design Status.
 */
export const GeometryDock = memo(function GeometryDock({
  initialInput,
  result,
  isLoading,
  presetSync,
  isMobileExpanded,
  onToggleMobileExpanded,
  onCustomEdit,
  onAnalyze,
}: GeometryDockProps) {
  const bandwidth = useMemo(
    () => (result ? computeSingleModeBandwidth(result.modes, result.input.f_GHz) : null),
    [result]
  );

  const regimeBadgeStyle = (() => {
    if (!bandwidth) {
      return { backgroundColor: "var(--evan-bg)", color: "var(--evan-text)" };
    }
    if (bandwidth.regime === "single-mode") {
      return { backgroundColor: "var(--prop-bg)", color: "var(--prop-text)" };
    }
    if (bandwidth.regime === "overmoded" || bandwidth.regime === "degenerate-dominant") {
      return { backgroundColor: "var(--accent-soft)", color: "var(--accent)" };
    }
    return { backgroundColor: "var(--warn-bg)", color: "var(--warn)" };
  })();

  return (
    <aside
      aria-label="Geometry Control Dock"
      className="no-print w-full shrink-0 lg:sticky lg:top-[76px] lg:w-[290px] xl:w-[320px] 2xl:w-[350px] lg:self-start"
    >
      {/* Mobile Collapsible Drawer Toggle */}
      <div className="mb-3 lg:hidden">
        <button
          type="button"
          onClick={onToggleMobileExpanded}
          aria-expanded={isMobileExpanded}
          aria-controls="geometry-dock-body"
          className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-4 py-3 text-left transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Geometry &amp; Sweep Dock
              </div>
              <div className="truncate font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                {result
                  ? `${result.input.a_mm} × ${result.input.b_mm} mm @ ${result.input.f_GHz} GHz · ${result.dominantMode?.id ?? "—"}`
                  : `${initialInput.a_mm} × ${initialInput.b_mm} mm @ ${initialInput.f_GHz} GHz`}
              </div>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-2 py-1 font-mono text-[11px] font-medium text-[var(--text-primary)]">
            <span>{isMobileExpanded ? "Hide" : "Edit"}</span>
            {isMobileExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>
      </div>

      <div
        id="geometry-dock-body"
        className={`${isMobileExpanded ? "block" : "hidden"} space-y-4 lg:block`}
      >
        <InputForm
          initialInput={initialInput}
          isLoading={isLoading}
          presetSync={presetSync}
          onCustomEdit={onCustomEdit}
          onAnalyze={onAnalyze}
        />

        {/* Live Design Status Strip */}
        <section
          aria-label="Live Design Status"
          className="overflow-hidden rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-crisp)] bg-[var(--toolbar-bg)] px-3.5 py-2">
            <div className="flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Live Design Status
              </h2>
            </div>

            {bandwidth && (
              <span
                className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                style={regimeBadgeStyle}
              >
                {bandwidth.regime === "overmoded" ? (
                  <RfTerm term="Overmoded">{bandwidth.regimeLabel}</RfTerm>
                ) : bandwidth.regime === "single-mode" ? (
                  <RfTerm term="Single-Mode Band">{bandwidth.regimeLabel}</RfTerm>
                ) : bandwidth.regime === "degenerate-dominant" ? (
                  <RfTerm term="Degenerate">{bandwidth.regimeLabel}</RfTerm>
                ) : (
                  bandwidth.regimeLabel
                )}
              </span>
            )}
          </div>

          <div className="p-3.5">
            {!result ? (
              <div className="space-y-2">
                <div className="skeleton-shimmer h-4 w-full rounded" />
                <div className="skeleton-shimmer h-4 w-3/4 rounded" />
                <div className="skeleton-shimmer h-4 w-2/3 rounded" />
              </div>
            ) : (
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/70 px-2.5 py-1.5">
                  <dt className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <RfTerm term="Dominant Mode" />
                  </dt>
                  <dd className="text-right font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    {result.dominantMode ? (
                      <span>
                        {result.dominantMode.id}{" "}
                        <span className="font-normal text-[var(--text-secondary)]">
                          ({result.dominantMode.fc_GHz.toFixed(2)} GHz)
                        </span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>

                <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/70 px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--text-secondary)]">
                      <RfTerm term="Single-Mode Band" /> [<RfTerm term="fc">fc1</RfTerm>, fc2]
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {bandwidth?.fc1 !== null && bandwidth?.fc1 !== undefined ? (
                        bandwidth.fc2 !== null ? (
                          `[${bandwidth.fc1.toFixed(2)}, ${bandwidth.fc2.toFixed(2)}] GHz`
                        ) : (
                          `[${bandwidth.fc1.toFixed(2)}, —] GHz`
                        )
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                  {bandwidth?.bandwidthGHz !== null && bandwidth?.bandwidthGHz !== undefined && (
                    <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      Usable BW:{" "}
                      <span className="font-semibold text-[var(--text-primary)]">
                        {bandwidth.bandwidthGHz.toFixed(2)} GHz
                      </span>{" "}
                      · Sweep @ <RfTerm term="f" /> {result.input.f_GHz} GHz
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/70 px-2.5 py-1.5">
                  <dt className="text-[var(--text-secondary)]">
                    <RfTerm term="Propagating" /> Count
                  </dt>
                  <dd className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    <span
                      style={{
                        color: result.propagatingCount > 0 ? "var(--prop-text)" : "var(--warn)",
                      }}
                    >
                      {result.propagatingCount}
                    </span>{" "}
                    <span className="font-normal text-[var(--text-secondary)]">
                      / {result.totalModes} modes
                    </span>
                  </dd>
                </div>
              </dl>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
});

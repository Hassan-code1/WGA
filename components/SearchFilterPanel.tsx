"use client";

import { Filter, RotateCcw, Search, X } from "lucide-react";
import { memo, useMemo, useRef, useState } from "react";
import { RfTerm } from "@/components/RfTerm";
import {
  filterModesPipeline,
  type ModeFilterCriteria,
  type ModeFilterOutput,
} from "@/lib/waveguide/filtering";
import type { ModeRecord } from "@/lib/waveguide/types";

export { filterModesPipeline };

interface SearchFilterPanelProps {
  modes: readonly ModeRecord[];
  matchedCount: number;
  onFilteredModesChange: (filtered: ModeRecord[]) => void;
}

/**
 * Live client-side mode search & cutoff filter controls powered directly
 * by custom linear search and binary search routines in lib/waveguide/algorithms.ts.
 */
export const SearchFilterPanel = memo(function SearchFilterPanel({
  modes,
  matchedCount,
  onFilteredModesChange,
}: SearchFilterPanelProps) {
  const [modeQuery, setModeQuery] = useState<string>("");
  const [belowFreq, setBelowFreq] = useState<string>("");
  const [rangeLow, setRangeLow] = useState<string>("");
  const [rangeHigh, setRangeHigh] = useState<string>("");
  const lastComputedRef = useRef<{
    modes: readonly ModeRecord[];
    criteria: ModeFilterCriteria;
    output: ModeFilterOutput;
  } | null>(null);

  function updateFilters(next: ModeFilterCriteria) {
    setModeQuery(next.modeQuery);
    setBelowFreq(next.belowFreq);
    setRangeLow(next.rangeLow);
    setRangeHigh(next.rangeHigh);

    const output = filterModesPipeline(modes, next);
    lastComputedRef.current = { modes, criteria: next, output };
    onFilteredModesChange(output.filtered);
  }

  function handleResetAll() {
    updateFilters({
      modeQuery: "",
      belowFreq: "",
      rangeLow: "",
      rangeHigh: "",
    });
  }

  const { isRangeInvalid, isBelowActive, isRangeActive, isModeActive } = useMemo(() => {
    const cached = lastComputedRef.current;
    if (
      cached &&
      cached.modes === modes &&
      cached.criteria.modeQuery === modeQuery &&
      cached.criteria.belowFreq === belowFreq &&
      cached.criteria.rangeLow === rangeLow &&
      cached.criteria.rangeHigh === rangeHigh
    ) {
      return cached.output;
    }
    return filterModesPipeline(modes, { modeQuery, belowFreq, rangeLow, rangeHigh });
  }, [modes, modeQuery, belowFreq, rangeLow, rangeHigh]);

  const hasAnyInput =
    modeQuery.trim() !== "" ||
    belowFreq.trim() !== "" ||
    rangeLow.trim() !== "" ||
    rangeHigh.trim() !== "";
  const hasAnyActivePill = isBelowActive || isRangeActive || isModeActive;

  const normalizedModePill = modeQuery.trim().toUpperCase().replace(/\s+/g, "");
  const rangeLowLabel = rangeLow.trim() !== "" ? rangeLow.trim() : "0";
  const rangeHighLabel = rangeHigh.trim() !== "" ? rangeHigh.trim() : "∞";

  const inputClassName =
    "mt-2 w-full rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 transition-colors duration-150 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25";

  return (
    <section
      data-tour="search-panel"
      aria-label="Search and Cutoff Filtering"
      className="no-print rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Mode Search &amp; Binary-Search Cutoff Filters
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="rounded border border-[var(--border-crisp)] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            Matched {matchedCount} of {modes.length} modes
          </span>
          <button
            type="button"
            onClick={handleResetAll}
            disabled={!hasAnyInput}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset All</span>
          </button>
        </div>
      </div>

      {hasAnyActivePill && (
        <div
          className="mt-3 flex flex-wrap items-center gap-2"
          aria-label="Active filters"
        >
          {isBelowActive && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 px-2.5 py-0.5 font-mono text-xs font-medium"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>fc &lt; {belowFreq.trim()} GHz</span>
              <button
                type="button"
                aria-label="Clear below frequency filter"
                onClick={() =>
                  updateFilters({ modeQuery, belowFreq: "", rangeLow, rangeHigh })
                }
                className="rounded-full p-0.5 transition-colors hover:bg-[var(--accent)]/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {isRangeActive && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${
                isRangeInvalid
                  ? "border-[var(--warn)]/40 bg-[var(--warn-bg)] text-[var(--warn)]"
                  : "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
              }`}
            >
              <span>
                Range: {rangeLowLabel}–{rangeHighLabel} GHz
              </span>
              <button
                type="button"
                aria-label="Clear cutoff range filter"
                onClick={() =>
                  updateFilters({
                    modeQuery,
                    belowFreq,
                    rangeLow: "",
                    rangeHigh: "",
                  })
                }
                className="rounded-full p-0.5 transition-colors hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {isModeActive && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 px-2.5 py-0.5 font-mono text-xs font-medium"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span>Mode: {normalizedModePill}</span>
              <button
                type="button"
                aria-label="Clear mode name filter"
                onClick={() =>
                  updateFilters({ modeQuery: "", belowFreq, rangeLow, rangeHigh })
                }
                className="rounded-full p-0.5 transition-colors hover:bg-[var(--accent)]/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        <div
          className={`rounded-md border p-3 transition-colors duration-150 ${
            isModeActive
              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
              : "border-[var(--border-crisp)] bg-[var(--bg-surface-2)]"
          }`}
        >
          <label
            htmlFor="search-mode-name"
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <Search className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>Mode Name / Prefix (Linear Scan)</span>
          </label>
          <input
            id="search-mode-name"
            type="text"
            placeholder="e.g., TE, TM, TE1, TE10"
            value={modeQuery}
            onChange={(e) =>
              updateFilters({
                modeQuery: e.target.value,
                belowFreq,
                rangeLow,
                rangeHigh,
              })
            }
            className={inputClassName}
          />
        </div>

        <div
          className={`rounded-md border p-3 transition-colors duration-150 ${
            isBelowActive
              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
              : "border-[var(--border-crisp)] bg-[var(--bg-surface-2)]"
          }`}
        >
          <label
            htmlFor="filter-below-fc"
            className="block text-xs font-semibold text-[var(--text-primary)]"
          >
            Below Frequency: <RfTerm term="fc" /> &lt; <RfTerm term="f" /> (Binary Search)
          </label>
          <input
            id="filter-below-fc"
            type="number"
            step="any"
            placeholder="Threshold f (GHz), e.g. 15"
            value={belowFreq}
            onChange={(e) =>
              updateFilters({
                modeQuery,
                belowFreq: e.target.value,
                rangeLow,
                rangeHigh,
              })
            }
            className={inputClassName}
          />
        </div>

        <div
          className={`rounded-md border p-3 transition-colors duration-150 ${
            isRangeInvalid
              ? "border-[var(--warn)] bg-[var(--warn-bg)]"
              : isRangeActive
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border-crisp)] bg-[var(--bg-surface-2)]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-[var(--text-primary)]">
              Cutoff Range: [f_low, f_high] (Binary Search)
            </span>
            {isRangeInvalid && (
              <span
                role="status"
                className="font-mono text-[11px] font-semibold text-[var(--warn)]"
              >
                Min &gt; Max
              </span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <input
              aria-label="Range lower bound f_low (GHz)"
              type="number"
              step="any"
              placeholder="f_low (GHz)"
              value={rangeLow}
              onChange={(e) =>
                updateFilters({
                  modeQuery,
                  belowFreq,
                  rangeLow: e.target.value,
                  rangeHigh,
                })
              }
              className="w-full rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 transition-colors duration-150 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
            />
            <input
              aria-label="Range upper bound f_high (GHz)"
              type="number"
              step="any"
              placeholder="f_high (GHz)"
              value={rangeHigh}
              onChange={(e) =>
                updateFilters({
                  modeQuery,
                  belowFreq,
                  rangeLow,
                  rangeHigh: e.target.value,
                })
              }
              className="w-full rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 transition-colors duration-150 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25"
            />
          </div>
        </div>
      </div>
    </section>
  );
});

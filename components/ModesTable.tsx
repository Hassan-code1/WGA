"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Table2,
} from "lucide-react";
import { memo, useMemo, useState } from "react";
import { RfTerm } from "@/components/RfTerm";
import { buildModesCsv, sanitizeCsvCell } from "@/lib/waveguide/csv";
import type { ModeRecord, WaveguideInput } from "@/lib/waveguide/types";

export { buildModesCsv, sanitizeCsvCell };

interface ModesTableProps {
  modes: readonly ModeRecord[];
  allModes: readonly ModeRecord[];
  input: WaveguideInput;
  onResetFilter: () => void;
  onViewFields?: (mode: ModeRecord) => void;
}

function formatNumber(value: number | null, digits = 4): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(digits);
}

function formatVelocity(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }
  return value.toExponential(4);
}

const ROWS_PER_PAGE = 50;
const PAGINATION_THRESHOLD = 100;

/** Full sorted modal analysis table with safe CSV export, pagination for large sweeps, copy feedback, field-view jump, and print trigger. */
export const ModesTable = memo(function ModesTable({
  modes,
  allModes,
  input,
  onResetFilter,
  onViewFields,
}: ModesTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [csvToast, setCsvToast] = useState<string | null>(null);
  const [page, setPage] = useState<number>(0);
  const [showAll, setShowAll] = useState<boolean>(false);
  const [prevModes, setPrevModes] = useState<readonly ModeRecord[]>(modes);

  if (prevModes !== modes) {
    setPrevModes(modes);
    setPage(0);
    setShowAll(false);
  }

  const rankMap = useMemo(() => {
    const map = new Map<string, number>();
    for (let i = 0; i < allModes.length; i++) {
      map.set(allModes[i].id, i + 1);
    }
    return map;
  }, [allModes]);

  const isPaginationEnabled = modes.length > PAGINATION_THRESHOLD;
  const totalPages = Math.max(1, Math.ceil(modes.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * ROWS_PER_PAGE;
  const endIdx = Math.min(modes.length, startIdx + ROWS_PER_PAGE);

  const visibleModes = useMemo(() => {
    if (!isPaginationEnabled || showAll) {
      return modes;
    }
    return modes.slice(startIdx, endIdx);
  }, [modes, isPaginationEnabled, showAll, startIdx, endIdx]);

  function handleExportCsv() {
    const csvContent = buildModesCsv(modes, rankMap);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `waveguide-${input.a_mm}x${input.b_mm}mm-${input.f_GHz}GHz.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setCsvToast(`Exported ${modes.length} mode(s) to CSV`);
    window.setTimeout(() => {
      setCsvToast(null);
    }, 2800);
  }

  function handleCopyMode(mode: ModeRecord) {
    if (typeof navigator === "undefined" || !navigator.clipboard) {
      return;
    }
    const summary =
      mode.status === "Propagating" &&
      mode.beta !== null &&
      mode.vp !== null &&
      mode.vg !== null &&
      mode.impedance !== null
        ? `${mode.id} (${mode.type}) | fc=${mode.fc_GHz.toFixed(4)} GHz | Propagating | beta=${mode.beta.toFixed(3)} rad/m | vp=${mode.vp.toExponential(4)} m/s | vg=${mode.vg.toExponential(4)} m/s | Z=${mode.impedance.toFixed(2)} Ohms`
        : `${mode.id} (${mode.type}) | fc=${mode.fc_GHz.toFixed(4)} GHz | Evanescent`;

    void navigator.clipboard.writeText(summary).then(() => {
      setCopiedId(mode.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === mode.id ? null : prev));
      }, 1400);
    });
  }

  function handlePrint() {
    window.print();
  }

  return (
    <section
      data-tour="modes-table"
      aria-label="Sorted Modes Data Table"
      className="print-surface rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Table2 className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Modal Propagation Table
          </h2>
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            ({modes.length} shown)
          </span>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {csvToast && (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded px-2.5 py-1 font-mono text-[11px] font-semibold"
              style={{
                backgroundColor: "var(--prop-bg)",
                color: "var(--prop-text)",
              }}
            >
              <Check className="h-3 w-3" />
              {csvToast}
            </span>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={modes.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] transition-colors duration-150 hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / Save Report</span>
          </button>
        </div>
      </div>

      {isPaginationEnabled && (
        <div className="no-print mt-4 flex flex-col gap-2 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[var(--text-secondary)]">
            {showAll ? (
              <>
                Showing all{" "}
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {modes.length}
                </span>{" "}
                modes
              </>
            ) : (
              <>
                Showing rows{" "}
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {startIdx + 1}–{endIdx}
                </span>{" "}
                of{" "}
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {modes.length}
                </span>{" "}
                ({ROWS_PER_PAGE} / page)
              </>
            )}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {!showAll && (
              <>
                <button
                  type="button"
                  onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                  disabled={safePage === 0}
                  aria-label="Previous modes page"
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                  Page {safePage + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((prev) => Math.min(totalPages - 1, prev + 1))}
                  disabled={safePage >= totalPages - 1}
                  aria-label="Next modes page"
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              aria-pressed={showAll}
              className="inline-flex items-center rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent)] transition-colors duration-150 hover:border-[var(--accent)]"
            >
              {showAll ? `Paginate (${ROWS_PER_PAGE} / page)` : `Show All (${modes.length})`}
            </button>
          </div>
        </div>
      )}

      <div className="print-expand mt-4 max-h-[520px] overflow-auto rounded-md border border-[var(--border-crisp)]">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-[var(--border-crisp)] bg-[var(--bg-surface-2)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] lg:whitespace-nowrap">
            <tr>
              <th className="px-3 py-2.5">Rank</th>
              <th className="px-3 py-2.5">Mode</th>
              <th className="px-3 py-2.5">
                Type (<RfTerm term="TE" />/<RfTerm term="TM" />)
              </th>
              <th className="px-3 py-2.5 text-right">
                <RfTerm term="fc" /> (GHz)
              </th>
              <th className="px-3 py-2.5">
                Status (<RfTerm term="Propagating">Prop</RfTerm>/<RfTerm term="Evanescent">Evan</RfTerm>)
              </th>
              <th className="px-3 py-2.5 text-right">
                <RfTerm term="β" /> (rad/m)
              </th>
              <th className="px-3 py-2.5 text-right">
                <RfTerm term="vp" /> (m/s)
              </th>
              <th className="px-3 py-2.5 text-right">
                <RfTerm term="vg" /> (m/s)
              </th>
              <th className="px-3 py-2.5 text-right">
                <RfTerm term="Z" /> (Ω)
              </th>
              <th className="no-print px-2 py-2.5 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-crisp)] font-mono tabular-nums">
            {modes.length === 0 ? (
              <tr>
                <td
                  colSpan={10}
                  className="px-4 py-10 text-center font-sans text-xs text-[var(--text-secondary)]"
                >
                  <p>No modes match the active search or cutoff filter criteria.</p>
                  <button
                    type="button"
                    onClick={onResetFilter}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)] transition-colors duration-150 hover:border-[var(--accent)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Filter</span>
                  </button>
                </td>
              </tr>
            ) : (
              visibleModes.map((mode, idx) => {
                const rank = rankMap.get(mode.id) ?? idx + 1;
                const isPropagating = mode.status === "Propagating";

                return (
                  <tr
                    key={mode.id}
                    className="transition-colors duration-150 hover:bg-[var(--bg-surface-2)]/70"
                    style={
                      isPropagating
                        ? { boxShadow: "inset 3px 0 0 var(--prop)" }
                        : undefined
                    }
                  >
                    <td className="px-3 py-2 text-[var(--text-secondary)]">#{rank}</td>
                    <td className="px-3 py-2 font-bold text-[var(--text-primary)]">
                      {mode.id}
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                        {mode.type}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text-primary)]">
                      {mode.fc_GHz.toFixed(4)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: isPropagating
                            ? "var(--prop-bg)"
                            : "var(--evan-bg)",
                          color: isPropagating ? "var(--prop-text)" : "var(--evan-text)",
                        }}
                      >
                        {mode.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text-primary)]">
                      {formatNumber(mode.beta, 3)}
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text-primary)]">
                      {formatVelocity(mode.vp)}
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text-primary)]">
                      {formatVelocity(mode.vg)}
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--text-primary)]">
                      {formatNumber(mode.impedance, 2)}
                    </td>
                    <td className="no-print px-2 py-2 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {onViewFields && (
                          <button
                            type="button"
                            onClick={() => onViewFields(mode)}
                            aria-label={`View field pattern for ${mode.id}`}
                            title={`View ${mode.id} Fields (Step 3)`}
                            className="inline-flex items-center justify-center rounded p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyMode(mode)}
                          aria-label={`Copy ${mode.id} parameters`}
                          title={`Copy ${mode.id} parameters`}
                          className="inline-flex items-center justify-center rounded p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                        >
                          {copiedId === mode.id ? (
                            <Check className="h-3.5 w-3.5 text-[var(--prop-text)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
});

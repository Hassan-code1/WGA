"use client";

import { BarChart3, ChevronLeft, ChevronRight } from "lucide-react";
import { memo, useMemo, useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RfTerm } from "@/components/RfTerm";
import { useTheme } from "@/components/ThemeProvider";
import type { ModeRecord } from "@/lib/waveguide/types";

interface SpectrumChartProps {
  modes: readonly ModeRecord[];
  operatingFrequencyGHz: number;
}

interface ChartDatum {
  id: string;
  fc_GHz: number;
  status: ModeRecord["status"];
  type: ModeRecord["type"];
  beta: number | null;
  impedance: number | null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ChartDatum }>;
}

const MAX_CHART_MODES_PER_PAGE = 40;

const CHART_THEME_COLORS = {
  light: {
    axisTick: "#526071",
    gridStroke: "#CBD4DF",
    propBar: "#1E8E3E",
    evanBar: "#64748B",
    refLine: "#CC1F1F",
    cursorFill: "rgba(15, 76, 117, 0.08)",
  },
  dark: {
    axisTick: "#94A3B8",
    gridStroke: "#283342",
    propBar: "#2FD08A",
    evanBar: "#64748B",
    refLine: "#F04444",
    cursorFill: "rgba(56, 152, 236, 0.10)",
  },
} as const;

function SpectrumTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const item = payload[0]?.payload;
  if (!item) {
    return null;
  }

  const isPropagating = item.status === "Propagating";

  return (
    <div className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
          {item.id}
        </span>
        <span
          className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
          style={{
            backgroundColor: isPropagating ? "var(--prop-bg)" : "var(--evan-bg)",
            color: isPropagating ? "var(--prop-text)" : "var(--evan-text)",
          }}
        >
          {item.status}
        </span>
      </div>
      <div className="mt-1.5 space-y-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
        <p>
          fc: <span className="text-[var(--text-primary)]">{item.fc_GHz.toFixed(4)} GHz</span>
        </p>
        <p>
          β:{" "}
          <span className="text-[var(--text-primary)]">
            {item.beta !== null ? `${item.beta.toFixed(3)} rad/m` : "—"}
          </span>
        </p>
        <p>
          Z_{item.type}:{" "}
          <span className="text-[var(--text-primary)]">
            {item.impedance !== null ? `${item.impedance.toFixed(2)} Ω` : "—"}
          </span>
        </p>
      </div>
    </div>
  );
}

/** Theme-synchronized cutoff frequency spectrum bar chart with 40-bar pagination. */
export const SpectrumChart = memo(function SpectrumChart({
  modes,
  operatingFrequencyGHz,
}: SpectrumChartProps) {
  const { theme } = useTheme();
  const [page, setPage] = useState(0);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const palette = theme === "dark" ? CHART_THEME_COLORS.dark : CHART_THEME_COLORS.light;
  const totalPages = Math.max(1, Math.ceil(modes.length / MAX_CHART_MODES_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * MAX_CHART_MODES_PER_PAGE;
  const endIdx = Math.min(modes.length, startIdx + MAX_CHART_MODES_PER_PAGE);
  const isPaginated = modes.length > MAX_CHART_MODES_PER_PAGE;

  const data: ChartDatum[] = useMemo(() => {
    const visibleModes = isPaginated ? modes.slice(startIdx, endIdx) : modes;
    return visibleModes.map((mode) => ({
      id: mode.id,
      fc_GHz: Number(mode.fc_GHz.toFixed(4)),
      status: mode.status,
      type: mode.type,
      beta: mode.beta,
      impedance: mode.impedance,
    }));
  }, [modes, isPaginated, startIdx, endIdx]);

  return (
    <section
      data-tour="spectrum-chart"
      aria-label="Cutoff Frequency Spectrum Chart"
      className="print-surface print-break-avoid flex h-full min-h-[340px] xl:min-h-[390px] 2xl:min-h-[430px] flex-col p-4 sm:p-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Cutoff Frequency Spectrum (<RfTerm term="fc" /> vs. Operating <RfTerm term="f" />)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3.5 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: "var(--prop)" }}
            />
            <span>
              <RfTerm term="Propagating" /> (f<sub>c</sub> &lt; f)
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: "var(--evan)" }}
            />
            <span>
              <RfTerm term="Evanescent" /> (f<sub>c</sub> ≥ f)
            </span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 font-mono tabular-nums"
            style={{ color: "var(--warn)" }}
          >
            <span
              className="h-0.5 w-4 border-t-2 border-dashed"
              style={{ borderColor: "var(--warn)" }}
            />
            <span>
              <RfTerm term="f" /> = {operatingFrequencyGHz} GHz
            </span>
          </span>
        </div>
      </div>

      {isPaginated && (
        <div className="mt-3 flex flex-col gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[var(--text-secondary)]">
            Showing modes{" "}
            <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {startIdx + 1}–{endIdx}
            </span>{" "}
            of{" "}
            <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
              {modes.length}
            </span>{" "}
            (capped at {MAX_CHART_MODES_PER_PAGE} bars per view)
          </span>

          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((prev) => Math.max(0, prev - 1))}
              disabled={safePage === 0}
              aria-label="Previous chart page"
              className="inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2 py-0.5 font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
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
              aria-label="Next chart page"
              className="inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2 py-0.5 font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 min-h-[268px] w-full flex-1">
        {!mounted ? (
          <div className="skeleton-shimmer flex h-full min-h-[268px] w-full items-center justify-center rounded border border-[var(--border-crisp)] font-mono text-xs text-[var(--text-secondary)]">
            Initializing spectrum analyzer...
          </div>
        ) : data.length === 0 ? (
          <div className="flex h-full min-h-[268px] w-full items-center justify-center rounded border border-dashed border-[var(--border-crisp)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-secondary)]">
            No modes to plot.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={data}
              margin={{ top: 18, right: 16, left: 4, bottom: 26 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={palette.gridStroke} />
              <XAxis
                dataKey="id"
                tick={{ fontSize: 11, fill: palette.axisTick, fontFamily: "var(--font-mono)" }}
                axisLine={{ stroke: palette.gridStroke }}
                tickLine={{ stroke: palette.gridStroke }}
                interval={data.length > 24 ? 1 : 0}
                angle={data.length > 14 ? -35 : 0}
                textAnchor={data.length > 14 ? "end" : "middle"}
                height={46}
              />
              <YAxis
                tick={{ fontSize: 11, fill: palette.axisTick, fontFamily: "var(--font-mono)" }}
                axisLine={{ stroke: palette.gridStroke }}
                tickLine={{ stroke: palette.gridStroke }}
                unit=" GHz"
                width={70}
                domain={[
                  0,
                  (dataMax: number) =>
                    Number((Math.max(dataMax, operatingFrequencyGHz) * 1.05).toFixed(2)),
                ]}
              />
              <Tooltip content={<SpectrumTooltip />} cursor={{ fill: palette.cursorFill }} />
              <ReferenceLine
                y={operatingFrequencyGHz}
                stroke={palette.refLine}
                strokeWidth={2}
                strokeDasharray="6 4"
                label={{
                  value: `f = ${operatingFrequencyGHz} GHz`,
                  position: "insideTopRight",
                  fill: palette.refLine,
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
              <Bar
                dataKey="fc_GHz"
                radius={[3, 3, 0, 0]}
                maxBarSize={40}
                isAnimationActive={!isPaginated}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={entry.status === "Propagating" ? palette.propBar : palette.evanBar}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
});

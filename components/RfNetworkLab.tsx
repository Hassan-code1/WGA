"use client";

import { Activity, Compass, Gauge, Sliders } from "lucide-react";
import dynamic from "next/dynamic";
import { memo, useMemo, useState, useSyncExternalStore } from "react";
import { RfTerm } from "@/components/RfTerm";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/components/ThemeProvider";
import {
  complex,
  computeRfNetworkSweep,
  resolveDefaultZ0,
  S_PARAM_DB_FLOOR,
  VSWR_MAX_CLAMP,
  type Complex,
  type RfSweepPoint,
} from "@/lib/waveguide/rfNetwork";
import type { AnalysisResult, ModeRecord } from "@/lib/waveguide/types";

interface RfNetworkLabProps {
  result: AnalysisResult;
  selectedMode: ModeRecord | null;
  onSelectMode?: (mode: ModeRecord) => void;
}

type ScaleMode = "db" | "linear";
type Z0Mode = "auto" | "custom";
type LoadPreset = "matched" | "mismatch-2-1" | "inductive" | "custom";

interface SweepChartDatum {
  f_GHz: number;
  s11Plot: number;
  s21Plot: number;
  s11Db: number;
  s21Db: number;
  s11Mag: number;
  s21Mag: number;
  vswr: number;
  isPropagating: boolean;
}

interface SParamTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: SweepChartDatum }>;
  scale: ScaleMode;
}

interface VswrTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: SweepChartDatum }>;
}

const CHART_PALETTE = {
  light: {
    axisTick: "#526071",
    gridStroke: "#CBD4DF",
    s11: "#0F4C75",
    s21: "#1E8E3E",
    vswr: "#0F4C75",
    fcLine: "#64748B",
    fOpLine: "#CC1F1F",
    vswrThreshold: "#1E8E3E",
  },
  dark: {
    axisTick: "#94A3B8",
    gridStroke: "#283342",
    s11: "#3898EC",
    s21: "#2FD08A",
    vswr: "#3898EC",
    fcLine: "#64748B",
    fOpLine: "#F04444",
    vswrThreshold: "#2FD08A",
  },
} as const;

function SParamTooltip({ active, payload, scale }: SParamTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0]?.payload;
  if (!item) {
    return null;
  }

  return (
    <div className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
          {item.f_GHz.toFixed(3)} GHz
        </span>
        <span
          className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
          style={{
            backgroundColor: item.isPropagating ? "var(--prop-bg)" : "var(--warn-bg)",
            color: item.isPropagating ? "var(--prop-text)" : "var(--warn)",
          }}
        >
          {item.isPropagating ? "Propagating" : "Evanescent"}
        </span>
      </div>
      <div className="mt-2 space-y-1 font-mono tabular-nums text-[var(--text-secondary)]">
        <p>
          |S₁₁|:{" "}
          <span className="font-semibold text-[var(--accent)]">
            {scale === "db"
              ? `${item.s11Db.toFixed(2)} dB (${item.s11Mag.toFixed(4)})`
              : `${item.s11Mag.toFixed(4)} (${item.s11Db.toFixed(2)} dB)`}
          </span>
        </p>
        <p>
          |S₂₁|:{" "}
          <span className="font-semibold text-[var(--prop-text)]">
            {scale === "db"
              ? `${item.s21Db.toFixed(2)} dB (${item.s21Mag.toFixed(4)})`
              : `${item.s21Mag.toFixed(4)} (${item.s21Db.toFixed(2)} dB)`}
          </span>
        </p>
      </div>
    </div>
  );
}

function VswrTooltip({ active, payload }: VswrTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0]?.payload;
  if (!item) {
    return null;
  }

  return (
    <div className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-xs shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <span className="font-mono text-sm font-bold tabular-nums text-[var(--text-primary)]">
          {item.f_GHz.toFixed(3)} GHz
        </span>
        <span
          className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold"
          style={{
            backgroundColor: item.isPropagating ? "var(--prop-bg)" : "var(--warn-bg)",
            color: item.isPropagating ? "var(--prop-text)" : "var(--warn)",
          }}
        >
          {item.isPropagating ? "Propagating" : "Evanescent"}
        </span>
      </div>
      <p className="mt-1.5 font-mono tabular-nums text-[var(--text-secondary)]">
        VSWR:{" "}
        <span className="font-semibold text-[var(--text-primary)]">
          {item.vswr >= VSWR_MAX_CLAMP - 1e-6
            ? `≥ ${VSWR_MAX_CLAMP.toFixed(1)} : 1`
            : `${item.vswr.toFixed(3)} : 1`}
        </span>
      </p>
    </div>
  );
}

function formatOperatingVswr(point: RfSweepPoint): string {
  if (point.vswr >= VSWR_MAX_CLAMP - 1e-6) {
    return `≥ ${VSWR_MAX_CLAMP.toFixed(1)} : 1`;
  }
  return `${point.vswr.toFixed(2)} : 1`;
}

function SmithChartSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-label="Loading Smith Chart">
      <div className="flex items-center justify-center rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/50 p-2">
        <div className="skeleton-shimmer aspect-square w-full max-w-[360px] rounded-full border border-[var(--border-crisp)]" />
      </div>
      <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-3">
        <div className="skeleton-shimmer h-4 w-40 rounded" />
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="skeleton-shimmer h-8 rounded" />
          <div className="skeleton-shimmer h-8 rounded" />
          <div className="skeleton-shimmer h-8 rounded" />
          <div className="skeleton-shimmer h-8 rounded" />
        </div>
      </div>
    </div>
  );
}

const SmithChart = dynamic(
  () => import("@/components/SmithChart").then((m) => m.SmithChart),
  {
    ssr: false,
    loading: () => <SmithChartSkeleton />,
  }
);

/**
 * Step 4: RF Network Lab — Frequency-swept 2-port S-Parameters (dB & Linear),
 * VSWR response, and interactive custom SVG Smith Chart.
 */
export const RfNetworkLab = memo(function RfNetworkLab({
  result,
  selectedMode,
  onSelectMode,
}: RfNetworkLabProps) {
  const { theme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const activeMode = selectedMode ?? result.dominantMode ?? result.modes[0] ?? null;

  const [lengthMm, setLengthMm] = useState<number>(50);
  const [z0Mode, setZ0Mode] = useState<Z0Mode>("auto");
  const [customZ0, setCustomZ0] = useState<number>(50);
  const [loadPreset, setLoadPreset] = useState<LoadPreset>("matched");
  const [customRL, setCustomRL] = useState<number>(50);
  const [customXL, setCustomXL] = useState<number>(0);
  const [scale, setScale] = useState<ScaleMode>("db");

  const palette = theme === "dark" ? CHART_PALETTE.dark : CHART_PALETTE.light;

  const effectiveZ0 = useMemo(() => {
    if (!activeMode) {
      return 50;
    }
    if (z0Mode === "auto") {
      return resolveDefaultZ0(activeMode);
    }
    return Math.min(1000, Math.max(50, Number.isFinite(customZ0) ? customZ0 : 50));
  }, [activeMode, z0Mode, customZ0]);

  const effectiveZL: Complex = useMemo(() => {
    if (loadPreset === "matched") {
      return complex(effectiveZ0, 0);
    }
    if (loadPreset === "mismatch-2-1") {
      return complex(effectiveZ0 * 2, 0);
    }
    if (loadPreset === "inductive") {
      return complex(effectiveZ0, effectiveZ0 * 0.8);
    }
    return complex(
      Math.max(0, Number.isFinite(customRL) ? customRL : effectiveZ0),
      Number.isFinite(customXL) ? customXL : 0
    );
  }, [loadPreset, effectiveZ0, customRL, customXL]);

  const sweep = useMemo(() => {
    if (!activeMode) {
      return null;
    }
    return computeRfNetworkSweep({
      mode: activeMode,
      a_mm: result.input.a_mm,
      b_mm: result.input.b_mm,
      operatingFreqGHz: result.input.f_GHz,
      length_mm: lengthMm,
      z0_ohm: effectiveZ0,
      zL: effectiveZL,
    });
  }, [activeMode, result.input.a_mm, result.input.b_mm, result.input.f_GHz, lengthMm, effectiveZ0, effectiveZL]);

  const chartData: SweepChartDatum[] = useMemo(() => {
    if (!sweep) {
      return [];
    }
    return sweep.points.map((pt) => ({
      f_GHz: Number(pt.f_GHz.toFixed(4)),
      s11Plot: scale === "db" ? Number(pt.s11Db.toFixed(3)) : Number(pt.s11Mag.toFixed(4)),
      s21Plot: scale === "db" ? Number(pt.s21Db.toFixed(3)) : Number(pt.s21Mag.toFixed(4)),
      s11Db: pt.s11Db,
      s21Db: pt.s21Db,
      s11Mag: pt.s11Mag,
      s21Mag: pt.s21Mag,
      vswr: Number(pt.vswr.toFixed(4)),
      isPropagating: pt.isPropagating,
    }));
  }, [sweep, scale]);

  if (!activeMode || !sweep) {
    return (
      <section
        aria-label="RF Network Lab"
        className="rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-secondary)]"
      >
        No waveguide modes available for RF network analysis.
      </section>
    );
  }

  const op = sweep.operatingPoint;
  const isVswrPass = op.vswr <= 2.0001;
  const isAutoMatchedToMode =
    z0Mode === "auto" && activeMode.status === "Propagating" && activeMode.impedance !== null;

  function applyPreset(preset: Exclude<LoadPreset, "custom">) {
    setLoadPreset(preset);
    if (preset === "matched") {
      setCustomRL(Number(effectiveZ0.toFixed(2)));
      setCustomXL(0);
    } else if (preset === "mismatch-2-1") {
      setCustomRL(Number((effectiveZ0 * 2).toFixed(2)));
      setCustomXL(0);
    } else {
      setCustomRL(Number(effectiveZ0.toFixed(2)));
      setCustomXL(Number((effectiveZ0 * 0.8).toFixed(2)));
    }
  }

  return (
    <section
      aria-label="RF Network Lab"
      className="no-print space-y-5 rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-crisp)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-crisp)]"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                RF Network Lab · 2-Port VNA Sweep
              </h2>
              <span
                className="rounded px-2 py-0.5 font-mono text-[11px] font-semibold"
                style={{
                  backgroundColor: op.isPropagating ? "var(--prop-bg)" : "var(--warn-bg)",
                  color: op.isPropagating ? "var(--prop-text)" : "var(--warn)",
                }}
              >
                {activeMode.id} ·{" "}
                <RfTerm term={op.isPropagating ? "Propagating" : "Evanescent"} /> @{" "}
                {result.input.f_GHz} GHz
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Lossless ABCD two-port <RfTerm term="S11">S-Parameters</RfTerm>,{" "}
              <RfTerm term="VSWR">standing-wave ratio</RfTerm> &amp; Smith Chart over [
              {(0.5 * sweep.fc_GHz).toFixed(2)}, {(2.0 * sweep.fc_GHz).toFixed(2)}] GHz (
              <RfTerm term="fc" /> = {sweep.fc_GHz.toFixed(3)} GHz)
            </p>
          </div>
        </div>

        {/* Scale Toggle: dB | Linear */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            S-Param Scale:
          </span>
          <div
            role="group"
            aria-label="S-Parameter Scale Toggle"
            className="inline-flex rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-0.5"
          >
            {(
              [
                { id: "db", label: "dB" },
                { id: "linear", label: "Linear" },
              ] as const
            ).map((opt) => {
              const active = scale === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setScale(opt.id)}
                  className={`rounded px-3 py-1 font-mono text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mini VNA Control Bar */}
      <div className="grid grid-cols-1 gap-4 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-4 md:grid-cols-2 xl:grid-cols-4">
        {/* 1. Mode Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="rf-mode-select"
            className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
          >
            <Sliders className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Reference Mode</span>
          </label>
          <select
            id="rf-mode-select"
            value={activeMode.id}
            onChange={(e) => {
              const found = result.modes.find((m) => m.id === e.target.value);
              if (found && onSelectMode) {
                onSelectMode(found);
              }
            }}
            className="w-full rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {result.modes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} · fc={m.fc_GHz.toFixed(3)} GHz ({m.status})
              </option>
            ))}
          </select>
          <p className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
            <RfTerm term="fc" /> = {sweep.fc_GHz.toFixed(4)} GHz
          </p>
        </div>

        {/* 2. Waveguide Section Length L (mm) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="rf-length-input"
              className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Section Length <RfTerm term="L" /> (mm)
            </label>
            <input
              id="rf-length-input"
              type="number"
              min={1}
              max={1000}
              step={1}
              value={lengthMm}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isFinite(val)) {
                  setLengthMm(Math.min(1000, Math.max(1, val)));
                }
              }}
              className="w-20 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2 py-0.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            />
          </div>
          <input
            aria-label="Waveguide section length slider in millimeters"
            type="range"
            min={5}
            max={250}
            step={1}
            value={Math.min(250, lengthMm)}
            onChange={(e) => setLengthMm(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
          <div className="flex justify-between font-mono text-[10px] text-[var(--text-secondary)]">
            <span>5 mm</span>
            <span>50 mm default</span>
            <span>250 mm</span>
          </div>
        </div>

        {/* 3. Reference Port Impedance Z0 */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Port Reference <RfTerm term="Z0">Z₀</RfTerm>
            </span>
            <div className="inline-flex rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                aria-pressed={z0Mode === "auto"}
                onClick={() => setZ0Mode("auto")}
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  z0Mode === "auto"
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Auto @ f
              </button>
              <button
                type="button"
                aria-pressed={z0Mode === "custom"}
                onClick={() => {
                  setCustomZ0(Math.round(Math.min(1000, Math.max(50, effectiveZ0))));
                  setZ0Mode("custom");
                }}
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  z0Mode === "custom"
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Custom
              </button>
            </div>
          </div>

          {z0Mode === "custom" ? (
            <div className="flex items-center gap-2">
              <input
                aria-label="Custom port reference impedance slider"
                type="range"
                min={50}
                max={1000}
                step={5}
                value={effectiveZ0}
                onChange={(e) => setCustomZ0(Number(e.target.value))}
                className="flex-1 accent-[var(--accent)]"
              />
              <input
                aria-label="Custom port reference impedance in Ohms"
                type="number"
                min={50}
                max={1000}
                step={1}
                value={Math.round(effectiveZ0)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setCustomZ0(Math.min(1000, Math.max(50, val)));
                  }
                }}
                className="w-20 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2 py-0.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              />
            </div>
          ) : (
            <div className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
              {effectiveZ0.toFixed(2)} Ω
            </div>
          )}

          <p className="font-mono text-[10px] text-[var(--text-secondary)]">
            {z0Mode === "auto"
              ? isAutoMatchedToMode
                ? `Matched to ${activeMode.id} wave impedance at f`
                : (
                  <>
                    <RfTerm term="η0">η₀</RfTerm> fallback (mode evanescent at f)
                  </>
                )
              : "User-defined port reference (50–1000 Ω)"}
          </p>
        </div>

        {/* 4. Load Impedance Z_L = R_L + j X_L */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Load Termination <RfTerm term="ZL">Z_L</RfTerm> (Ω)
          </span>
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "matched", label: "Matched" },
                { id: "mismatch-2-1", label: "2:1 Mismatch" },
                { id: "inductive", label: "Inductive Load" },
              ] as const
            ).map((preset) => {
              const active = loadPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "border-[var(--border-crisp)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <label className="flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px]">
              <span className="text-[var(--text-secondary)]">R_L</span>
              <input
                aria-label="Load resistance R_L in Ohms"
                type="number"
                min={0}
                max={5000}
                step={5}
                value={Number(effectiveZL.re.toFixed(1))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setCustomRL(Math.max(0, Math.min(5000, val)));
                    setCustomXL(effectiveZL.im);
                    setLoadPreset("custom");
                  }
                }}
                className="w-full bg-transparent text-right font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px]">
              <span className="text-[var(--text-secondary)]">jX_L</span>
              <input
                aria-label="Load reactance X_L in Ohms"
                type="number"
                min={-5000}
                max={5000}
                step={5}
                value={Number(effectiveZL.im.toFixed(1))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setCustomRL(effectiveZL.re);
                    setCustomXL(Math.max(-5000, Math.min(5000, val)));
                    setLoadPreset("custom");
                  }
                }}
                className="w-full bg-transparent text-right font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Main Visualization Grid: S-Params + VSWR (left) | Smith Chart (right) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div data-tour="sparam-vswr" className="space-y-5 xl:col-span-7">
          {/* S-Parameter Chart */}
          <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-xs font-semibold uppercase tracking-[0.07em] text-[var(--text-primary)]">
                  2-Port S-Parameters ({scale === "db" ? "dB" : "Linear Magnitude"})
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span
                    className="h-0.5 w-3.5"
                    style={{ backgroundColor: palette.s11 }}
                  />
                  <RfTerm term="S11">S₁₁</RfTerm>:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {scale === "db"
                      ? `${op.s11Db.toFixed(2)} dB`
                      : op.s11Mag.toFixed(4)}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span
                    className="h-0.5 w-3.5"
                    style={{ backgroundColor: palette.s21 }}
                  />
                  <RfTerm term="S21">S₂₁</RfTerm>:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {scale === "db"
                      ? `${op.s21Db.toFixed(2)} dB`
                      : op.s21Mag.toFixed(4)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="h-[260px] xl:h-[290px] 2xl:h-[320px] w-full">
              {!mounted ? (
                <div className="skeleton-shimmer flex h-full w-full items-center justify-center rounded-md border border-[var(--border-crisp)] font-mono text-xs text-[var(--text-secondary)]">
                  Initializing S-parameter sweep...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart
                    data={chartData}
                    margin={{ top: 14, right: 16, left: 4, bottom: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.gridStroke} />
                    <XAxis
                      dataKey="f_GHz"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(val: number) => `${val.toFixed(1)}`}
                      unit=" GHz"
                      tick={{ fontSize: 10, fill: palette.axisTick, fontFamily: "var(--font-mono)" }}
                      axisLine={{ stroke: palette.gridStroke }}
                      tickLine={{ stroke: palette.gridStroke }}
                    />
                    <YAxis
                      domain={scale === "db" ? [S_PARAM_DB_FLOOR, 0] : [0, 1]}
                      ticks={
                        scale === "db"
                          ? [-60, -45, -30, -15, 0]
                          : [0, 0.25, 0.5, 0.75, 1]
                      }
                      unit={scale === "db" ? " dB" : ""}
                      width={58}
                      tick={{ fontSize: 10, fill: palette.axisTick, fontFamily: "var(--font-mono)" }}
                      axisLine={{ stroke: palette.gridStroke }}
                      tickLine={{ stroke: palette.gridStroke }}
                    />
                    <Tooltip content={<SParamTooltip scale={scale} />} />
                    <ReferenceLine
                      x={Number(sweep.fc_GHz.toFixed(4))}
                      stroke={palette.fcLine}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{
                        value: `fc=${sweep.fc_GHz.toFixed(2)}`,
                        position: "insideTopLeft",
                        fill: palette.fcLine,
                        fontSize: 10,
                        fontWeight: 600,
                      }}
                    />
                    <ReferenceLine
                      x={Number(result.input.f_GHz.toFixed(4))}
                      stroke={palette.fOpLine}
                      strokeDasharray="6 3"
                      strokeWidth={1.75}
                      label={{
                        value: `f=${result.input.f_GHz}`,
                        position: "insideTopRight",
                        fill: palette.fOpLine,
                        fontSize: 10,
                        fontWeight: 600,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="s11Plot"
                      name="S11"
                      stroke={palette.s11}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="s21Plot"
                      name="S21"
                      stroke={palette.s21}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* VSWR Chart */}
          <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-xs font-semibold uppercase tracking-[0.07em] text-[var(--text-primary)]">
                  Input <RfTerm term="VSWR" /> vs. Frequency
                </h3>
              </div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums"
                style={{
                  borderColor: isVswrPass ? "var(--prop)" : "var(--warn)",
                  backgroundColor: isVswrPass ? "var(--prop-bg)" : "var(--warn-bg)",
                  color: isVswrPass ? "var(--prop-text)" : "var(--warn)",
                }}
              >
                <span>
                  <RfTerm term="VSWR" /> @ {result.input.f_GHz} GHz =
                </span>
                <span>{formatOperatingVswr(op)}</span>
              </span>
            </div>

            <div className="h-[240px] xl:h-[270px] 2xl:h-[300px] w-full">
              {!mounted ? (
                <div className="skeleton-shimmer flex h-full w-full items-center justify-center rounded-md border border-[var(--border-crisp)] font-mono text-xs text-[var(--text-secondary)]">
                  Initializing VSWR trace...
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart
                    data={chartData}
                    margin={{ top: 14, right: 16, left: 4, bottom: 16 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.gridStroke} />
                    <XAxis
                      dataKey="f_GHz"
                      type="number"
                      domain={["dataMin", "dataMax"]}
                      tickFormatter={(val: number) => `${val.toFixed(1)}`}
                      unit=" GHz"
                      tick={{ fontSize: 10, fill: palette.axisTick, fontFamily: "var(--font-mono)" }}
                      axisLine={{ stroke: palette.gridStroke }}
                      tickLine={{ stroke: palette.gridStroke }}
                    />
                    <YAxis
                      domain={[
                        1,
                        (dataMax: number) =>
                          Math.max(3, Math.min(VSWR_MAX_CLAMP, Math.ceil(dataMax))),
                      ]}
                      width={46}
                      tick={{ fontSize: 10, fill: palette.axisTick, fontFamily: "var(--font-mono)" }}
                      axisLine={{ stroke: palette.gridStroke }}
                      tickLine={{ stroke: palette.gridStroke }}
                    />
                    <Tooltip content={<VswrTooltip />} />
                    <ReferenceLine
                      y={2}
                      stroke={palette.vswrThreshold}
                      strokeDasharray="5 4"
                      strokeWidth={1.5}
                      label={{
                        value: "VSWR = 2.0",
                        position: "insideTopRight",
                        fill: palette.vswrThreshold,
                        fontSize: 10,
                        fontWeight: 600,
                      }}
                    />
                    <ReferenceLine
                      x={Number(sweep.fc_GHz.toFixed(4))}
                      stroke={palette.fcLine}
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <ReferenceLine
                      x={Number(result.input.f_GHz.toFixed(4))}
                      stroke={palette.fOpLine}
                      strokeDasharray="6 3"
                      strokeWidth={1.75}
                    />
                    <Line
                      type="monotone"
                      dataKey="vswr"
                      name="VSWR"
                      stroke={palette.vswr}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Custom SVG Smith Chart */}
        <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-4 xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.07em] text-[var(--text-primary)]">
                Impedance Smith Chart (<RfTerm term="Γ">Γin</RfTerm>)
              </h3>
              <p className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                <RfTerm term="Z0">Z₀</RfTerm> = {effectiveZ0.toFixed(1)} Ω ·{" "}
                <RfTerm term="ZL">Z_L</RfTerm> = {effectiveZL.re.toFixed(1)}{" "}
                {effectiveZL.im >= 0 ? `+ j${effectiveZL.im.toFixed(1)}` : `- j${Math.abs(effectiveZL.im).toFixed(1)}`} Ω
              </p>
            </div>
            <span className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
              <RfTerm term="L" /> = {lengthMm} mm
            </span>
          </div>

          <SmithChart
            points={sweep.points}
            operatingPoint={op}
            modeId={activeMode.id}
            z0_ohm={effectiveZ0}
          />
        </div>
      </div>
    </section>
  );
});

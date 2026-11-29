"use client";

import { memo, useCallback, useId, useMemo, useRef, useState } from "react";
import { RfTerm } from "@/components/RfTerm";
import { useTheme } from "@/components/ThemeProvider";
import { VSWR_MAX_CLAMP, type RfSweepPoint } from "@/lib/waveguide/rfNetwork";

interface SmithChartProps {
  points: readonly RfSweepPoint[];
  operatingPoint: RfSweepPoint;
  modeId: string;
  z0_ohm: number;
}

const RESISTANCE_CIRCLES = [0.2, 0.5, 1, 2, 5] as const;
const REACTANCE_ARCS = [0.5, 1, 2] as const;

const SMITH_PALETTE = {
  light: {
    bg: "#F7F9FB",
    outerStroke: "#526071",
    gridStroke: "#CBD4DF",
    primeStroke: "#9FB0C4",
    labelText: "#526071",
    copper: "#0F4C75",
    copperSoft: "rgba(15, 76, 117, 0.20)",
    emerald: "#1E8E3E",
    hoverDot: "#1A202C",
    dotRing: "#FFFFFF",
  },
  dark: {
    bg: "#0F141A",
    outerStroke: "#94A3B8",
    gridStroke: "#283342",
    primeStroke: "#3A4A5E",
    labelText: "#94A3B8",
    copper: "#3898EC",
    copperSoft: "rgba(56, 152, 236, 0.22)",
    emerald: "#2FD08A",
    hoverDot: "#EDF2F7",
    dotRing: "#0F141A",
  },
} as const;

const SVG_SIZE = 380;
const CENTER = SVG_SIZE / 2;
const RADIUS = 148;

function gammaToSvg(re: number, im: number): { x: number; y: number } {
  return {
    x: CENTER + re * RADIUS,
    y: CENTER - im * RADIUS,
  };
}

function formatSignedImag(val: number, decimals = 2): string {
  const abs = Math.abs(val).toFixed(decimals);
  return val >= 0 ? `+ j${abs}` : `- j${abs}`;
}

/**
 * Custom theme-aware SVG Smith Chart rendering unit circle, constant-r circles,
 * constant-x arcs, the swept Gamma_in(f) copper locus, and interactive readout.
 */
export const SmithChart = memo(function SmithChart({
  points,
  operatingPoint,
  modeId,
  z0_ohm,
}: SmithChartProps) {
  const { theme } = useTheme();
  const clipId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const palette = theme === "dark" ? SMITH_PALETTE.dark : SMITH_PALETTE.light;

  const svgPoints = useMemo(
    () =>
      points.map((pt) => {
        const pos = gammaToSvg(pt.gammaIn.re, pt.gammaIn.im);
        return { pt, x: pos.x, y: pos.y };
      }),
    [points]
  );

  const locusPath = useMemo(() => {
    if (svgPoints.length === 0) {
      return "";
    }
    return svgPoints
      .map((item, idx) => `${idx === 0 ? "M" : "L"} ${item.x.toFixed(2)} ${item.y.toFixed(2)}`)
      .join(" ");
  }, [svgPoints]);

  const operatingSvg = useMemo(
    () => gammaToSvg(operatingPoint.gammaIn.re, operatingPoint.gammaIn.im),
    [operatingPoint]
  );

  const activePoint =
    hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : operatingPoint;
  const activeSvg =
    hoveredIdx !== null && svgPoints[hoveredIdx] ? svgPoints[hoveredIdx] : null;

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg || svgPoints.length === 0) {
        return;
      }
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const pointerX = ((event.clientX - rect.left) / rect.width) * SVG_SIZE;
      const pointerY = ((event.clientY - rect.top) / rect.height) * SVG_SIZE;

      let bestIdx = 0;
      let bestDistSq = Infinity;
      for (let i = 0; i < svgPoints.length; i++) {
        const dx = svgPoints[i].x - pointerX;
        const dy = svgPoints[i].y - pointerY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }

      // Snap if pointer is within the Smith chart plotting region
      if (bestDistSq <= 42 * 42) {
        setHoveredIdx(bestIdx);
      } else {
        setHoveredIdx(null);
      }
    },
    [svgPoints]
  );

  const startSvg = svgPoints[0] ?? null;

  return (
    <div data-tour="smith-chart" className="flex flex-col gap-3">
      <div className="relative flex items-center justify-center rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/50 p-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          role="img"
          aria-label={`Smith Chart for ${modeId} referenced to ${z0_ohm.toFixed(1)} Ohms`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredIdx(null)}
          className="h-auto w-full max-w-[360px] xl:max-w-[440px] 2xl:max-w-[520px] select-none"
        >
          <defs>
            <clipPath id={clipId}>
              <circle cx={CENTER} cy={CENTER} r={RADIUS} />
            </clipPath>
          </defs>

          {/* Chart Disk Background */}
          <circle cx={CENTER} cy={CENTER} r={RADIUS} fill={palette.bg} />

          {/* Clipped Smith Chart Gridlines */}
          <g clipPath={`url(#${clipId})`}>
            {/* Horizontal Real Resistance Axis (x = 0) */}
            <line
              x1={CENTER - RADIUS}
              y1={CENTER}
              x2={CENTER + RADIUS}
              y2={CENTER}
              stroke={palette.primeStroke}
              strokeWidth={1}
            />

            {/* Constant-Resistance Circles: center (r/(r+1), 0), radius 1/(r+1) */}
            {RESISTANCE_CIRCLES.map((r) => {
              const cx = CENTER + (r / (r + 1)) * RADIUS;
              const cr = (1 / (r + 1)) * RADIUS;
              const isPrime = r === 1;
              return (
                <circle
                  key={`r-${r}`}
                  cx={cx}
                  cy={CENTER}
                  r={cr}
                  fill="none"
                  stroke={isPrime ? palette.primeStroke : palette.gridStroke}
                  strokeWidth={isPrime ? 1.15 : 0.9}
                />
              );
            })}

            {/* Constant-Reactance Arcs: center (1, 1/x), radius 1/|x| */}
            {REACTANCE_ARCS.map((xAbs) => {
              const ar = (1 / xAbs) * RADIUS;
              const cx = CENTER + RADIUS;
              const cyPos = CENTER - (1 / xAbs) * RADIUS;
              const cyNeg = CENTER + (1 / xAbs) * RADIUS;
              const isPrime = xAbs === 1;
              const stroke = isPrime ? palette.primeStroke : palette.gridStroke;
              const strokeWidth = isPrime ? 1.1 : 0.9;
              return (
                <g key={`x-${xAbs}`}>
                  <circle
                    cx={cx}
                    cy={cyPos}
                    r={ar}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                  <circle
                    cx={cx}
                    cy={cyNeg}
                    r={ar}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                  />
                </g>
              );
            })}

            {/* Frequency-Sweep Locus Gamma_in(f) */}
            {locusPath && (
              <path
                d={locusPath}
                fill="none"
                stroke={palette.copper}
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>

          {/* Unit Circle Boundary (|Gamma| = 1) */}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke={palette.outerStroke}
            strokeWidth={1.4}
          />

          {/* Resistance Labels along the Real Axis */}
          {RESISTANCE_CIRCLES.map((r) => {
            const leftEdgeGamma = (r - 1) / (r + 1);
            const lx = CENTER + leftEdgeGamma * RADIUS;
            return (
              <text
                key={`rlbl-${r}`}
                x={lx + 2}
                y={CENTER - 4}
                fontSize="9"
                fontFamily="var(--font-mono)"
                fill={palette.labelText}
              >
                {r}
              </text>
            );
          })}

          {/* Short / Open Endpoint Labels */}
          <text
            x={CENTER - RADIUS - 6}
            y={CENTER + 3}
            textAnchor="end"
            fontSize="9"
            fontFamily="var(--font-mono)"
            fill={palette.labelText}
          >
            0
          </text>
          <text
            x={CENTER + RADIUS + 6}
            y={CENTER + 3}
            textAnchor="start"
            fontSize="9"
            fontFamily="var(--font-mono)"
            fill={palette.labelText}
          >
            ∞
          </text>

          {/* Constant-Reactance Arc Perimeter Labels (x = +/- 0.5, +/- 1, +/- 2) */}
          {REACTANCE_ARCS.map((xAbs) => {
            const denom = xAbs * xAbs + 1;
            const re = (xAbs * xAbs - 1) / denom;
            const im = (2 * xAbs) / denom;
            const labelRadius = RADIUS + 12;

            const topX = CENTER + re * labelRadius;
            const topY = CENTER - im * labelRadius + 3;
            const botX = CENTER + re * labelRadius;
            const botY = CENTER + im * labelRadius + 3;

            const anchor = re > 0.15 ? "start" : re < -0.15 ? "end" : "middle";

            return (
              <g key={`xlbl-${xAbs}`}>
                <text
                  x={topX}
                  y={topY}
                  textAnchor={anchor}
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fill={palette.labelText}
                >
                  +j{xAbs}
                </text>
                <text
                  x={botX}
                  y={botY}
                  textAnchor={anchor}
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fill={palette.labelText}
                >
                  -j{xAbs}
                </text>
              </g>
            );
          })}

          {/* Sweep Start Indicator (f_min) */}
          {startSvg && (
            <circle
              cx={startSvg.x}
              cy={startSvg.y}
              r={3}
              fill={palette.bg}
              stroke={palette.copper}
              strokeWidth={1.5}
            />
          )}

          {/* Operating Frequency Marker (f) */}
          <circle
            cx={operatingSvg.x}
            cy={operatingSvg.y}
            r={9}
            fill={palette.copperSoft}
          />
          <circle
            cx={operatingSvg.x}
            cy={operatingSvg.y}
            r={5}
            fill={palette.copper}
            stroke={palette.dotRing}
            strokeWidth={1.75}
          />

          {/* Interactive Hover Marker */}
          {activeSvg && hoveredIdx !== null && (
            <g>
              <circle
                cx={activeSvg.x}
                cy={activeSvg.y}
                r={5.5}
                fill={palette.hoverDot}
                stroke={palette.dotRing}
                strokeWidth={1.5}
              />
            </g>
          )}
        </svg>
      </div>

      {/* Live Smith Chart Readout Panel */}
      <div className="rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-crisp)] pb-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: hoveredIdx !== null ? palette.hoverDot : palette.copper,
              }}
            />
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {hoveredIdx !== null ? "Cursor Sweep Point" : "Operating Point (f)"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
              {activePoint.f_GHz.toFixed(3)} GHz
            </span>
            <span
              className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
              style={{
                backgroundColor: activePoint.isPropagating
                  ? "var(--prop-bg)"
                  : "var(--warn-bg)",
                color: activePoint.isPropagating ? "var(--prop-text)" : "var(--warn)",
              }}
            >
              <RfTerm term={activePoint.isPropagating ? "Propagating" : "Evanescent"} />
            </span>
          </div>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 font-mono tabular-nums">
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              Normalized z = r + jx
            </span>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {activePoint.zNorm
                ? `${activePoint.zNorm.re.toFixed(2)} ${formatSignedImag(activePoint.zNorm.im)}`
                : "∞ (Open Limit)"}
            </span>
          </div>

          <div>
            <span className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              <RfTerm term="VSWR" />
            </span>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {activePoint.vswr >= VSWR_MAX_CLAMP - 1e-6
                ? `≥ ${VSWR_MAX_CLAMP.toFixed(1)} : 1`
                : `${activePoint.vswr.toFixed(2)} : 1`}
            </span>
          </div>

          <div>
            <span className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              |<RfTerm term="Γ">Γin</RfTerm>| Magnitude
            </span>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {activePoint.gammaMag.toFixed(4)}
            </span>
          </div>

          <div>
            <span className="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              ∠<RfTerm term="Γ">Γin</RfTerm> Phase
            </span>
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              {activePoint.gammaPhaseDeg.toFixed(1)}°
            </span>
          </div>
        </div>

        <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
          Hover along the swept locus to inspect frequency-swept impedance. Center{" "}
          <code className="font-mono text-[var(--text-primary)]">(1 + j0)</code> represents{" "}
          <code className="font-mono text-[var(--text-primary)]">
            <RfTerm term="Z0">Z₀</RfTerm> = {z0_ohm.toFixed(1)} Ω
          </code>
          .
        </p>
      </div>
    </div>
  );
});

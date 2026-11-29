"use client";

import {
  ArrowLeft,
  Box,
  Info,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Waves,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RfTerm } from "@/components/RfTerm";
import { useTheme } from "@/components/ThemeProvider";
import {
  buildModeIdentificationGuide,
  createWaveguide3DContext,
  cstJetColor,
  evaluateWaveguide3DPoint,
  sampleXYCrossSection,
  sampleXZTopView,
  sampleYZSideView,
  type FieldGridResult,
  type FieldPlane,
  type FieldViewMode,
  type Waveguide3DContext,
} from "@/lib/waveguide/fields";
import type { ModeRecord, WaveguideInput } from "@/lib/waveguide/types";

interface FieldPatternViewerProps {
  modes: readonly ModeRecord[];
  input: WaveguideInput;
  selectedMode: ModeRecord | null;
  onSelectMode: (mode: ModeRecord) => void;
  onBackToExplorer?: () => void;
  isActive?: boolean;
}

type FieldQuantity = "E" | "H";

const VIEW_MODE_TABS: ReadonlyArray<{ id: FieldViewMode; label: string; subtitle: string }> = [
  { id: "3d", label: "3D Block (CST View)", subtitle: "Interactive 3D waveguide with CST Jet colormap" },
  { id: "xy", label: "2D Cross-Section (XY)", subtitle: "z = λg / 4 (or z = 0 evanescent)" },
  { id: "xz", label: "2D Top (XZ)", subtitle: "Slice y = b / 2" },
  { id: "yz", label: "2D Side (YZ)", subtitle: "Slice x = a / 2" },
];

const DEFAULT_YAW_RAD = 2.42; // ~139 deg: Port 1 (z=0) front-left, +Z extending back-right
const DEFAULT_PITCH_RAD = 0.42; // ~24 deg elevation looking down onto top wall
const DEFAULT_ZOOM = 1.0;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3.0;

function clampZoom(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_ZOOM;
  }
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
}

const CANVAS_THEME_2D = {
  light: {
    bg: "#F7F9FB",
    wall: "#1A202C",
    wallInner: "#9FB0C4",
    grid: "rgba(26, 32, 44, 0.08)",
    text: "#1A202C",
    textMuted: "#526071",
    eColor: "#0F4C75",
    hColor: "#1E8E3E",
  },
  dark: {
    bg: "#0F141A",
    wall: "#EDF2F7",
    wallInner: "#3A4A5E",
    grid: "rgba(237, 242, 247, 0.08)",
    text: "#EDF2F7",
    textMuted: "#94A3B8",
    eColor: "#3898EC",
    hColor: "#2FD08A",
  },
} as const;

const CANVAS_THEME_3D = {
  light: {
    bgTop: "#DCE3EC",
    bgBottom: "#F7F9FC",
    wireframe: "#1A202C",
    portRed: "#CC1F1F",
    text: "#1A202C",
    textMuted: "#526071",
    legendBorder: "#9FB0C4",
    axisX: "#CC1F1F",
    axisY: "#1E8E3E",
    axisZ: "#0F4C75",
    vectorStroke: "#FFFFFF",
    vectorOutline: "rgba(26, 32, 44, 0.72)",
  },
  dark: {
    bgTop: "#111720",
    bgBottom: "#1B2430",
    wireframe: "#CBD4DF",
    portRed: "#F04444",
    text: "#EDF2F7",
    textMuted: "#94A3B8",
    legendBorder: "#3A4A5E",
    axisX: "#F04444",
    axisY: "#2FD08A",
    axisZ: "#3898EC",
    vectorStroke: "#FFFFFF",
    vectorOutline: "rgba(15, 20, 26, 0.85)",
  },
} as const;

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface FaceSpec {
  id: "port1" | "port2" | "top" | "bottom" | "sideLeft" | "sideRight";
  normal: Vec3;
  center: Vec3;
  nu: number;
  nv: number;
  pointAt: (u: number, v: number, ctx: Waveguide3DContext) => Vec3;
}

const WAVEGUIDE_FACES: readonly FaceSpec[] = [
  {
    id: "port1",
    normal: { x: 0, y: 0, z: -1 },
    center: { x: 0.5, y: 0.5, z: 0 },
    nu: 24,
    nv: 16,
    pointAt: (u, v, c) => ({ x: u * c.a_m, y: v * c.b_m, z: 0 }),
  },
  {
    id: "port2",
    normal: { x: 0, y: 0, z: 1 },
    center: { x: 0.5, y: 0.5, z: 1 },
    nu: 24,
    nv: 16,
    pointAt: (u, v, c) => ({ x: u * c.a_m, y: v * c.b_m, z: c.length_m }),
  },
  {
    id: "top",
    normal: { x: 0, y: 1, z: 0 },
    center: { x: 0.5, y: 1, z: 0.5 },
    nu: 28,
    nv: 16,
    pointAt: (u, v, c) => ({ x: v * c.a_m, y: c.b_m, z: u * c.length_m }),
  },
  {
    id: "bottom",
    normal: { x: 0, y: -1, z: 0 },
    center: { x: 0.5, y: 0, z: 0.5 },
    nu: 28,
    nv: 16,
    pointAt: (u, v, c) => ({ x: v * c.a_m, y: 0, z: u * c.length_m }),
  },
  {
    id: "sideLeft",
    normal: { x: -1, y: 0, z: 0 },
    center: { x: 0, y: 0.5, z: 0.5 },
    nu: 28,
    nv: 16,
    pointAt: (u, v, c) => ({ x: 0, y: v * c.b_m, z: u * c.length_m }),
  },
  {
    id: "sideRight",
    normal: { x: 1, y: 0, z: 0 },
    center: { x: 1, y: 0.5, z: 0.5 },
    nu: 28,
    nv: 16,
    pointAt: (u, v, c) => ({ x: c.a_m, y: v * c.b_m, z: u * c.length_m }),
  },
];

function rotatePoint(
  wx: number,
  wy: number,
  wz: number,
  cosY: number,
  sinY: number,
  cosP: number,
  sinP: number
): Vec3 {
  const x1 = wx * cosY + wz * sinY;
  const z1 = -wx * sinY + wz * cosY;
  const y2 = wy * cosP - z1 * sinP;
  const z2 = wy * sinP + z1 * cosP;
  return { x: x1, y: y2, z: z2 };
}

function drawArrow2D(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  dashed: boolean,
  alpha: number,
  lineWidth = 1.5
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 2) {
    return;
  }

  const angle = Math.atan2(dy, dx);
  const headLen = Math.min(6.5, Math.max(3.5, len * 0.34));

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";

  if (dashed) {
    ctx.setLineDash([4, 3]);
  }
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - Math.cos(angle) * (headLen * 0.55), y1 - Math.sin(angle) * (headLen * 0.55));
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(
    x1 - headLen * Math.cos(angle - Math.PI / 6),
    y1 - headLen * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x1 - headLen * Math.cos(angle + Math.PI / 6),
    y1 - headLen * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawOutOfPlaneGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  value: number,
  color: string
) {
  const absVal = Math.abs(value);
  if (absVal < 0.14) {
    return;
  }

  const radius = 3.2 + absVal * 3.4;
  ctx.save();
  ctx.globalAlpha = Math.min(0.95, 0.35 + absVal * 0.65);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.3;

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  if (value > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.3, radius * 0.32), 0, Math.PI * 2);
    ctx.fill();
  } else {
    const offset = radius * 0.58;
    ctx.beginPath();
    ctx.moveTo(cx - offset, cy - offset);
    ctx.lineTo(cx + offset, cy + offset);
    ctx.moveTo(cx + offset, cy - offset);
    ctx.lineTo(cx - offset, cy + offset);
    ctx.stroke();
  }
  ctx.restore();
}

function computeDisplayAspect(plane: FieldPlane, grid: FieldGridResult): number {
  const rawAspect = grid.height_m > 0 ? grid.width_m / grid.height_m : 2;
  if (plane === "xy") {
    return Math.min(4.5, Math.max(0.35, rawAspect));
  }
  return Math.min(3.4, Math.max(1.25, rawAspect));
}

function drawCst3DWaveguideFrame(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  cssHeight: number,
  wg: Waveguide3DContext,
  yawRad: number,
  pitchRad: number,
  zoom: number,
  phaseRad: number,
  fieldQuantity: FieldQuantity,
  showWireframe: boolean,
  showVectors: boolean,
  themeMode: "light" | "dark"
) {
  const palette = themeMode === "dark" ? CANVAS_THEME_3D.dark : CANVAS_THEME_3D.light;

  // 1. CST-style gradient viewport background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  // Reserve right strip for CST Rainbow colorbar legend
  const legendReservedWidth = 84;
  const plotWidth = Math.max(200, cssWidth - legendReservedWidth);
  const centerX = plotWidth * 0.48;
  const centerY = cssHeight * 0.52;

  const hx = wg.a_m / 2;
  const hy = wg.b_m / 2;
  const hz = wg.length_m / 2;
  const normRadius = Math.max(1e-9, Math.hypot(hx, hy, hz));
  const camDist = 4.2;
  const projScale = Math.min(plotWidth, cssHeight) * 0.37 * zoom;

  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);

  const projectWorld = (x_m: number, y_m: number, z_m: number) => {
    const wx = (x_m - hx) / normRadius;
    const wy = (y_m - hy) / normRadius;
    const wz = (z_m - hz) / normRadius;
    const cam = rotatePoint(wx, wy, wz, cosY, sinY, cosP, sinP);
    const persp = camDist / Math.max(0.5, camDist - cam.z);
    return {
      sx: centerX + cam.x * projScale * persp,
      sy: centerY - cam.y * projScale * persp,
      camZ: cam.z,
      persp,
    };
  };

  // 2. Backface culling in perspective camera space
  const visibleFaces: Array<{ face: FaceSpec; depth: number }> = [];
  for (const face of WAVEGUIDE_FACES) {
    const fcWorldX = (face.center.x * wg.a_m - hx) / normRadius;
    const fcWorldY = (face.center.y * wg.b_m - hy) / normRadius;
    const fcWorldZ = (face.center.z * wg.length_m - hz) / normRadius;
    const fcCam = rotatePoint(fcWorldX, fcWorldY, fcWorldZ, cosY, sinY, cosP, sinP);
    const nCam = rotatePoint(
      face.normal.x,
      face.normal.y,
      face.normal.z,
      cosY,
      sinY,
      cosP,
      sinP
    );

    const viewX = -fcCam.x;
    const viewY = -fcCam.y;
    const viewZ = camDist - fcCam.z;
    const dot = nCam.x * viewX + nCam.y * viewY + nCam.z * viewZ;
    if (dot > 0) {
      visibleFaces.push({ face, depth: fcCam.z });
    }
  }

  visibleFaces.sort((a, b) => a.depth - b.depth);

  // 3. Render subdivided color-mapped quads on visible faces
  for (const { face } of visibleFaces) {
    const nu = face.nu;
    const nv = face.nv;

    // Precompute grid vertices for fast quad drawing
    const gridPts: Array<{ sx: number; sy: number }> = new Array((nu + 1) * (nv + 1));
    for (let iv = 0; iv <= nv; iv++) {
      const v = iv / nv;
      for (let iu = 0; iu <= nu; iu++) {
        const u = iu / nu;
        const p = face.pointAt(u, v, wg);
        const proj = projectWorld(p.x, p.y, p.z);
        gridPts[iv * (nu + 1) + iu] = { sx: proj.sx, sy: proj.sy };
      }
    }

    ctx.lineWidth = 0.8;
    for (let iv = 0; iv < nv; iv++) {
      const vc = (iv + 0.5) / nv;
      for (let iu = 0; iu < nu; iu++) {
        const uc = (iu + 0.5) / nu;
        const pt = face.pointAt(uc, vc, wg);
        const evaluated = evaluateWaveguide3DPoint(wg, pt.x, pt.y, pt.z, phaseRad);
        const normVal = fieldQuantity === "E" ? evaluated.eNorm : evaluated.hNorm;
        const fill = cstJetColor(normVal);

        const p00 = gridPts[iv * (nu + 1) + iu];
        const p10 = gridPts[iv * (nu + 1) + (iu + 1)];
        const p11 = gridPts[(iv + 1) * (nu + 1) + (iu + 1)];
        const p01 = gridPts[(iv + 1) * (nu + 1) + iu];

        ctx.beginPath();
        ctx.moveTo(p00.sx, p00.sy);
        ctx.lineTo(p10.sx, p10.sy);
        ctx.lineTo(p11.sx, p11.sy);
        ctx.lineTo(p01.sx, p01.sy);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;
        ctx.fill();
        ctx.stroke();
      }
    }

    // Optional Vector Overlay on the visible face
    if (showVectors) {
      const vCols = face.id === "port1" || face.id === "port2" ? 7 : 9;
      const vRows = 5;
      const arrowWorldLen = Math.min(wg.a_m, wg.b_m) * 0.24;
      const peakScale = fieldQuantity === "E" ? wg.ePeak : wg.hPeak;

      for (let iv = 0; iv < vRows; iv++) {
        const vc = (iv + 0.5) / vRows;
        for (let iu = 0; iu < vCols; iu++) {
          const uc = (iu + 0.5) / vCols;
          const pt = face.pointAt(uc, vc, wg);
          const { raw } = evaluateWaveguide3DPoint(wg, pt.x, pt.y, pt.z, phaseRad);

          const vx = fieldQuantity === "E" ? raw.Ex : raw.Hx;
          const vy = fieldQuantity === "E" ? raw.Ey : raw.Hy;
          const vz = fieldQuantity === "E" ? raw.Ez : raw.Hz;
          const vMag = Math.hypot(vx, vy, vz);
          const normMag = Math.min(1, vMag / peakScale);
          if (normMag < 0.08 || vMag <= 1e-12) {
            continue;
          }

          const dirX = vx / vMag;
          const dirY = vy / vMag;
          const dirZ = vz / vMag;
          const scaleLen = arrowWorldLen * (0.45 + 0.75 * normMag);

          const startProj = projectWorld(
            pt.x - dirX * scaleLen * 0.35,
            pt.y - dirY * scaleLen * 0.35,
            pt.z - dirZ * scaleLen * 0.35
          );
          const endProj = projectWorld(
            pt.x + dirX * scaleLen * 0.65,
            pt.y + dirY * scaleLen * 0.65,
            pt.z + dirZ * scaleLen * 0.65
          );

          drawArrow2D(
            ctx,
            startProj.sx,
            startProj.sy,
            endProj.sx,
            endProj.sy,
            palette.vectorOutline,
            false,
            0.85,
            2.6
          );
          drawArrow2D(
            ctx,
            startProj.sx,
            startProj.sy,
            endProj.sx,
            endProj.sy,
            palette.vectorStroke,
            false,
            0.96,
            1.35
          );
        }
      }
    }

    // Crisp face wireframe outline
    if (showWireframe) {
      const c00 = projectWorld(
        face.pointAt(0, 0, wg).x,
        face.pointAt(0, 0, wg).y,
        face.pointAt(0, 0, wg).z
      );
      const c10 = projectWorld(
        face.pointAt(1, 0, wg).x,
        face.pointAt(1, 0, wg).y,
        face.pointAt(1, 0, wg).z
      );
      const c11 = projectWorld(
        face.pointAt(1, 1, wg).x,
        face.pointAt(1, 1, wg).y,
        face.pointAt(1, 1, wg).z
      );
      const c01 = projectWorld(
        face.pointAt(0, 1, wg).x,
        face.pointAt(0, 1, wg).y,
        face.pointAt(0, 1, wg).z
      );

      ctx.save();
      ctx.strokeStyle = palette.wireframe;
      ctx.lineWidth = 1.4;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(c00.sx, c00.sy);
      ctx.lineTo(c10.sx, c10.sy);
      ctx.lineTo(c11.sx, c11.sy);
      ctx.lineTo(c01.sx, c01.sy);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. Crisp CST Port Red outline on Port 1 face (z = 0)
  const port1Visible = visibleFaces.some((entry) => entry.face.id === "port1");
  const p1Corners = [
    projectWorld(0, 0, 0),
    projectWorld(wg.a_m, 0, 0),
    projectWorld(wg.a_m, wg.b_m, 0),
    projectWorld(0, wg.b_m, 0),
  ];

  ctx.save();
  ctx.strokeStyle = palette.portRed;
  ctx.lineWidth = port1Visible ? 2.6 : 1.5;
  ctx.lineJoin = "round";
  if (!port1Visible) {
    ctx.setLineDash([5, 4]);
    ctx.globalAlpha = 0.72;
  }
  ctx.beginPath();
  ctx.moveTo(p1Corners[0].sx, p1Corners[0].sy);
  ctx.lineTo(p1Corners[1].sx, p1Corners[1].sy);
  ctx.lineTo(p1Corners[2].sx, p1Corners[2].sy);
  ctx.lineTo(p1Corners[3].sx, p1Corners[3].sy);
  ctx.closePath();
  ctx.stroke();

  // Port 1 badge tag
  const portAnchor = p1Corners[3];
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  const badgeText = "Port 1 (z=0)";
  const badgeW = ctx.measureText(badgeText).width + 10;
  const badgeX = Math.max(8, Math.min(plotWidth - badgeW - 8, portAnchor.sx - 6));
  const badgeY = Math.max(26, portAnchor.sy - 10);
  ctx.fillStyle = palette.portRed;
  ctx.fillRect(badgeX, badgeY - 11, badgeW, 15);
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "left";
  ctx.fillText(badgeText, badgeX + 5, badgeY);
  ctx.restore();

  // 5. Header annotation inside viewport (top-left)
  ctx.save();
  ctx.fillStyle = palette.text;
  ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "left";
  const spanLabel = wg.isEvanescent
    ? `L = ${(wg.length_m * 1e3).toFixed(1)} mm (Evanescent Decay)`
    : `L = ${(wg.length_m * 1e3).toFixed(1)} mm (~${(wg.length_m / (wg.lambdaG_m ?? wg.length_m)).toFixed(1)} λg)`;
  ctx.fillText(
    `${wg.mode.id} · ${fieldQuantity === "E" ? "|E|-Field" : "|H|-Field"} · ${spanLabel}`,
    12,
    20
  );
  ctx.fillStyle = palette.textMuted;
  ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    `a = ${(wg.a_m * 1e3).toFixed(2)} mm × b = ${(wg.b_m * 1e3).toFixed(2)} mm · Drag to orbit · Scroll to zoom`,
    12,
    cssHeight - 12
  );
  ctx.restore();

  // 6. Live 3D XYZ Axis Triad in bottom-right of plot area
  const triadOriginX = plotWidth - 46;
  const triadOriginY = cssHeight - 46;
  const triadLen = 26;
  const triadAxes = [
    { label: "X", color: palette.axisX, vec: rotatePoint(1, 0, 0, cosY, sinY, cosP, sinP) },
    { label: "Y", color: palette.axisY, vec: rotatePoint(0, 1, 0, cosY, sinY, cosP, sinP) },
    { label: "Z", color: palette.axisZ, vec: rotatePoint(0, 0, 1, cosY, sinY, cosP, sinP) },
  ].sort((a, b) => a.vec.z - b.vec.z);

  ctx.save();
  ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const axis of triadAxes) {
    const ex = triadOriginX + axis.vec.x * triadLen;
    const ey = triadOriginY - axis.vec.y * triadLen;
    drawArrow2D(ctx, triadOriginX, triadOriginY, ex, ey, axis.color, false, 0.95, 1.8);
    ctx.fillStyle = axis.color;
    ctx.fillText(
      axis.label,
      triadOriginX + axis.vec.x * (triadLen + 10),
      triadOriginY - axis.vec.y * (triadLen + 10)
    );
  }
  ctx.fillStyle = palette.text;
  ctx.beginPath();
  ctx.arc(triadOriginX, triadOriginY, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 7. Vertical CST Rainbow Colorbar Legend on the right edge
  const barW = 14;
  const barX = cssWidth - 62;
  const barTop = 40;
  const barBottom = cssHeight - 28;
  const barH = Math.max(80, barBottom - barTop);

  ctx.save();
  const barGrad = ctx.createLinearGradient(0, barTop, 0, barTop + barH);
  barGrad.addColorStop(0.0, cstJetColor(1.0));
  barGrad.addColorStop(0.25, cstJetColor(0.75));
  barGrad.addColorStop(0.5, cstJetColor(0.5));
  barGrad.addColorStop(0.75, cstJetColor(0.25));
  barGrad.addColorStop(1.0, cstJetColor(0.0));
  ctx.fillStyle = barGrad;
  ctx.fillRect(barX, barTop, barW, barH);

  ctx.strokeStyle = palette.legendBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barTop, barW, barH);

  ctx.fillStyle = palette.text;
  ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(fieldQuantity === "E" ? "|E| norm" : "|H| norm", barX + barW / 2, barTop - 12);

  ctx.fillStyle = palette.textMuted;
  ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const tick of [1.0, 0.75, 0.5, 0.25, 0.0]) {
    const ty = barTop + (1 - tick) * barH;
    ctx.beginPath();
    ctx.moveTo(barX + barW, ty);
    ctx.lineTo(barX + barW + 4, ty);
    ctx.stroke();
    ctx.fillText(tick.toFixed(2), barX + barW + 7, ty);
  }
  ctx.restore();
}

/**
 * Step 3: Mode ID Lab supporting an interactive 3D Rectangular Waveguide Block
 * (CST Studio Suite Rainbow Jet colormap + orbit/phase animation) and 2D XY/XZ/YZ slices.
 */
export const FieldPatternViewer = memo(function FieldPatternViewer({
  modes,
  input,
  selectedMode,
  onSelectMode,
  onBackToExplorer,
  isActive = true,
}: FieldPatternViewerProps) {
  const { theme } = useTheme();
  const [viewMode, setViewMode] = useState<FieldViewMode>("3d");
  const [fieldQuantity, setFieldQuantity] = useState<FieldQuantity>("E");
  const [showWireframe, setShowWireframe] = useState<boolean>(true);
  const [showVectors, setShowVectors] = useState<boolean>(false);

  // 2D slice toggles
  const [showE, setShowE] = useState<boolean>(true);
  const [showH, setShowH] = useState<boolean>(true);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);

  // 3D animation & orbit state (kept in refs for 60fps zero-re-render drag & animation)
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document !== "undefined" ? !document.hidden : true
  );
  const [phaseDeg, setPhaseDeg] = useState<number>(90);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(700);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseSliderRef = useRef<HTMLInputElement | null>(null);
  const phaseLabelRef = useRef<HTMLSpanElement | null>(null);
  const zoomLabelRef = useRef<HTMLSpanElement | null>(null);

  const yawRef = useRef<number>(DEFAULT_YAW_RAD);
  const pitchRef = useRef<number>(DEFAULT_PITCH_RAD);
  const zoomRef = useRef<number>(DEFAULT_ZOOM);
  const phaseRadRef = useRef<number>((90 * Math.PI) / 180);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ startDist: number; startZoom: number }>({
    startDist: 0,
    startZoom: DEFAULT_ZOOM,
  });
  const dragStateRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const pendingDragRafRef = useRef<number | null>(null);

  const activeMode = selectedMode ?? modes[0] ?? null;

  const wg3D = useMemo<Waveguide3DContext | null>(() => {
    if (!activeMode) {
      return null;
    }
    return createWaveguide3DContext(activeMode, input.a_mm, input.b_mm, input.f_GHz);
  }, [activeMode, input.a_mm, input.b_mm, input.f_GHz]);

  const plane2D: FieldPlane = viewMode === "3d" ? "xy" : viewMode;

  const grid2D = useMemo<FieldGridResult | null>(() => {
    if (!activeMode || viewMode === "3d") {
      return null;
    }
    if (plane2D === "xy") {
      const aspect = input.a_mm / Math.max(input.b_mm, 0.01);
      const cols = aspect >= 1 ? 17 : 11;
      const rows = aspect >= 1 ? Math.max(7, Math.round(17 / Math.min(aspect, 3))) : 15;
      return sampleXYCrossSection(activeMode, input.a_mm, input.b_mm, input.f_GHz, cols, rows);
    }
    if (plane2D === "xz") {
      return sampleXZTopView(activeMode, input.a_mm, input.b_mm, input.f_GHz, 20, 11);
    }
    return sampleYZSideView(activeMode, input.a_mm, input.b_mm, input.f_GHz, 20, 9);
  }, [activeMode, viewMode, plane2D, input.a_mm, input.b_mm, input.f_GHz]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }

    const updateWidth = (nextWidth: number) => {
      const rounded = Math.round(nextWidth);
      if (rounded > 0) {
        setContainerWidth((prev) => (prev === rounded ? prev : rounded));
      }
    };

    updateWidth(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    let rafId = 0;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const measured = entry.contentRect.width;
        if (measured > 0) {
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(() => updateWidth(measured));
        }
      }
    });
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  // Dimensions for 2D vs 3D canvas (preserve mobile/tablet sizing; allow higher cap on large desktops)
  const isLargeDesktop = containerWidth >= 900;
  const padX = 52;
  const padTop = 34;
  const padBottom = 42;
  const boxWidth2D = Math.max(220, containerWidth - padX * 2);
  const displayAspect2D = grid2D ? computeDisplayAspect(plane2D, grid2D) : 2.25;
  const maxHeight2D = isLargeDesktop ? 520 : 420;
  const boxHeight2D = Math.min(maxHeight2D, Math.max(170, Math.round(boxWidth2D / displayAspect2D)));

  const cssWidth =
    viewMode === "3d" ? Math.max(300, containerWidth - 16) : boxWidth2D + padX * 2;
  const cssHeight =
    viewMode === "3d"
      ? isLargeDesktop
        ? Math.round(Math.min(560, Math.max(460, cssWidth * 0.46)))
        : Math.round(Math.min(460, Math.max(330, cssWidth * 0.56)))
      : boxHeight2D + padTop + padBottom;

  const draw3DNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !wg3D) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 3) : 1;
    const targetW = Math.round(cssWidth * dpr);
    const targetH = Math.round(cssHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawCst3DWaveguideFrame(
      ctx,
      cssWidth,
      cssHeight,
      wg3D,
      yawRef.current,
      pitchRef.current,
      zoomRef.current,
      phaseRadRef.current,
      fieldQuantity,
      showWireframe,
      showVectors,
      theme
    );
  }, [wg3D, cssWidth, cssHeight, fieldQuantity, showWireframe, showVectors, theme]);

  const schedule3DRedraw = useCallback(() => {
    if (isPlaying || pendingDragRafRef.current !== null) {
      return;
    }
    pendingDragRafRef.current = window.requestAnimationFrame(() => {
      pendingDragRafRef.current = null;
      draw3DNow();
    });
  }, [isPlaying, draw3DNow]);

  const applyZoom = useCallback(
    (nextZoom: number) => {
      const clamped = clampZoom(nextZoom);
      zoomRef.current = clamped;
      if (zoomLabelRef.current) {
        zoomLabelRef.current.textContent = `${Math.round(clamped * 100)}%`;
      }
      schedule3DRedraw();
    },
    [schedule3DRedraw]
  );

  // Draw 3D scene whenever static config changes or when switching into 3D mode
  useEffect(() => {
    if (viewMode === "3d") {
      if (zoomLabelRef.current) {
        zoomLabelRef.current.textContent = `${Math.round(zoomRef.current * 100)}%`;
      }
      draw3DNow();
    }
  }, [viewMode, draw3DNow]);

  // Non-passive wheel listener on 3D canvas so scroll zooms waveguide without page scroll bleed
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || viewMode !== "3d") {
      return;
    }

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const deltaY =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * 120
            : event.deltaY;
      const factor = Math.exp(-deltaY * 0.0015);
      applyZoom(zoomRef.current * factor);
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, [viewMode, applyZoom]);

  // Pause background rAF work when the browser tab becomes hidden
  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    const handleVisibilityChange = () => {
      setIsTabVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Cancel any pending drag/zoom rAF callback on unmount or view switch
  useEffect(() => {
    return () => {
      if (pendingDragRafRef.current !== null) {
        window.cancelAnimationFrame(pendingDragRafRef.current);
        pendingDragRafRef.current = null;
      }
    };
  }, [viewMode]);

  // 60fps wave propagation rAF loop (mutates refs + slider DOM directly to avoid React re-render lag)
  useEffect(() => {
    if (!isActive || !isTabVisible || viewMode !== "3d" || !isPlaying) {
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        return;
      }
      const dtSec = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const nextPhase = (phaseRadRef.current + dtSec * 2.4) % (Math.PI * 2);
      phaseRadRef.current = nextPhase;

      const deg = Math.round((nextPhase * 180) / Math.PI) % 360;
      if (phaseSliderRef.current) {
        phaseSliderRef.current.value = String(deg);
      }
      if (phaseLabelRef.current) {
        phaseLabelRef.current.textContent = `${deg}°`;
      }

      draw3DNow();
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      const finalDeg = Math.round((phaseRadRef.current * 180) / Math.PI) % 360;
      setPhaseDeg(finalDeg);
    };
  }, [isActive, isTabVisible, viewMode, isPlaying, draw3DNow]);

  // 2D slice renderer (preserved for XY, XZ, YZ views)
  useEffect(() => {
    if (viewMode === "3d") {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || !grid2D || !activeMode) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 3) : 1;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = theme === "dark" ? CANVAS_THEME_2D.dark : CANVAS_THEME_2D.light;

    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const x0 = padX;
    const y0 = padTop;

    if (showHeatmap) {
      const cellW = boxWidth2D / grid2D.cols;
      const cellH = boxHeight2D / grid2D.rows;
      for (const sample of grid2D.samples) {
        const cx = x0 + sample.u * boxWidth2D;
        const cy = y0 + (1 - sample.v) * boxHeight2D;
        const intensity = sample.intensity;
        if (intensity <= 0.01) {
          continue;
        }
        const alpha =
          theme === "dark" ? 0.06 + intensity * 0.32 : 0.05 + intensity * 0.24;
        ctx.fillStyle =
          sample.eVec.mag >= sample.hVec.mag
            ? theme === "dark"
              ? `rgba(56, 152, 236, ${alpha.toFixed(3)})`
              : `rgba(15, 76, 117, ${alpha.toFixed(3)})`
            : theme === "dark"
              ? `rgba(47, 208, 138, ${alpha.toFixed(3)})`
              : `rgba(30, 142, 62, ${alpha.toFixed(3)})`;
        ctx.fillRect(cx - cellW / 2, cy - cellH / 2, cellW + 0.6, cellH + 0.6);
      }
    }

    ctx.save();
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = x0 + (boxWidth2D * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + boxHeight2D);
      ctx.stroke();

      const gy = y0 + (boxHeight2D * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + boxWidth2D, gy);
      ctx.stroke();
    }
    ctx.restore();

    const cellSpacing = Math.min(boxWidth2D / grid2D.cols, boxHeight2D / grid2D.rows);
    const maxArrowLen = Math.max(10, cellSpacing * 0.44);

    if (showH) {
      for (const s of grid2D.samples) {
        const cx = x0 + s.u * boxWidth2D;
        const cy = y0 + (1 - s.v) * boxHeight2D;
        const planarMag = Math.hypot(s.hVec.u, s.hVec.v);
        if (planarMag > 0.08) {
          const dx = s.hVec.u * maxArrowLen;
          const dy = -s.hVec.v * maxArrowLen;
          drawArrow2D(
            ctx,
            cx - dx * 0.45,
            cy - dy * 0.45,
            cx + dx * 0.55,
            cy + dy * 0.55,
            palette.hColor,
            true,
            Math.min(0.95, 0.35 + planarMag * 0.65)
          );
        }
        drawOutOfPlaneGlyph(ctx, cx, cy, s.hVec.outOfPlane, palette.hColor);
      }
    }

    if (showE) {
      for (const s of grid2D.samples) {
        const cx = x0 + s.u * boxWidth2D;
        const cy = y0 + (1 - s.v) * boxHeight2D;
        const planarMag = Math.hypot(s.eVec.u, s.eVec.v);
        if (planarMag > 0.08) {
          const dx = s.eVec.u * maxArrowLen;
          const dy = -s.eVec.v * maxArrowLen;
          drawArrow2D(
            ctx,
            cx - dx * 0.45,
            cy - dy * 0.45,
            cx + dx * 0.55,
            cy + dy * 0.55,
            palette.eColor,
            false,
            Math.min(0.98, 0.4 + planarMag * 0.6)
          );
        }
        drawOutOfPlaneGlyph(ctx, cx, cy, s.eVec.outOfPlane, palette.eColor);
      }
    }

    ctx.save();
    ctx.strokeStyle = palette.wall;
    ctx.lineWidth = plane2D === "xy" ? 3 : 2;
    if (plane2D === "xy") {
      ctx.strokeRect(x0, y0, boxWidth2D, boxHeight2D);
    } else {
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + boxWidth2D, y0);
      ctx.moveTo(x0, y0 + boxHeight2D);
      ctx.lineTo(x0 + boxWidth2D, y0 + boxHeight2D);
      ctx.stroke();

      ctx.strokeStyle = palette.wallInner;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0, y0 + boxHeight2D);
      ctx.moveTo(x0 + boxWidth2D, y0);
      ctx.lineTo(x0 + boxWidth2D, y0 + boxHeight2D);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle = palette.textMuted;
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";

    const widthLabel =
      plane2D === "xy"
        ? `x: 0 → a = ${input.a_mm} mm`
        : grid2D.isEvanescent
          ? `z: 0 → ${(grid2D.width_m * 1e3).toFixed(1)} mm (Evanescent Decay)`
          : `z: 0 → λg = ${(grid2D.width_m * 1e3).toFixed(2)} mm`;

    const heightLabel =
      plane2D === "xy"
        ? `b = ${input.b_mm} mm`
        : plane2D === "xz"
          ? `a = ${input.a_mm} mm`
          : `b = ${input.b_mm} mm`;

    const topMeta =
      plane2D === "xy"
        ? grid2D.isEvanescent
          ? `${activeMode.id} · z = 0 mm (Evanescent)`
          : `${activeMode.id} · z = λg / 4 = ${(((grid2D.lambdaG_m ?? 0) * 1e3) / 4).toFixed(2)} mm`
        : plane2D === "xz"
          ? `${activeMode.id} · Top Slice y = b/2 (${(input.b_mm / 2).toFixed(2)} mm)`
          : `${activeMode.id} · Side Slice x = a/2 (${(input.a_mm / 2).toFixed(2)} mm)`;

    ctx.textAlign = "left";
    ctx.fillStyle = palette.text;
    ctx.fillText(topMeta, x0, y0 - 11);

    ctx.textAlign = "center";
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(widthLabel, x0 + boxWidth2D / 2, y0 + boxHeight2D + 24);

    ctx.save();
    ctx.translate(x0 - 20, y0 + boxHeight2D / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(heightLabel, 0, 0);
    ctx.restore();

    ctx.restore();
  }, [
    viewMode,
    grid2D,
    activeMode,
    plane2D,
    showE,
    showH,
    showHeatmap,
    theme,
    cssWidth,
    cssHeight,
    boxWidth2D,
    boxHeight2D,
    input.a_mm,
    input.b_mm,
  ]);

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (viewMode !== "3d") {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    activePointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (activePointersRef.current.size === 1) {
      dragStateRef.current = {
        active: true,
        lastX: event.clientX,
        lastY: event.clientY,
      };
      setIsDragging(true);
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStateRef.current = {
        startDist: dist,
        startZoom: zoomRef.current,
      };
      dragStateRef.current.active = false;
      setIsDragging(false);
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (viewMode !== "3d" || !activePointersRef.current.has(event.pointerId)) {
      return;
    }
    activePointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStateRef.current.startDist > 0 && dist > 0) {
        applyZoom(pinchStateRef.current.startZoom * (dist / pinchStateRef.current.startDist));
      }
      return;
    }

    if (activePointersRef.current.size === 1 && dragStateRef.current.active) {
      const dx = event.clientX - dragStateRef.current.lastX;
      const dy = event.clientY - dragStateRef.current.lastY;
      dragStateRef.current.lastX = event.clientX;
      dragStateRef.current.lastY = event.clientY;

      yawRef.current += dx * 0.009;
      pitchRef.current = Math.max(
        -Math.PI * 0.46,
        Math.min(Math.PI * 0.46, pitchRef.current + dy * 0.009)
      );

      schedule3DRedraw();
    }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    activePointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      pinchStateRef.current.startDist = 0;
      dragStateRef.current = {
        active: true,
        lastX: remaining.x,
        lastY: remaining.y,
      };
      setIsDragging(true);
    } else if (activePointersRef.current.size === 0) {
      pinchStateRef.current.startDist = 0;
      dragStateRef.current.active = false;
      setIsDragging(false);
    }
  }

  function handleResetView() {
    yawRef.current = DEFAULT_YAW_RAD;
    pitchRef.current = DEFAULT_PITCH_RAD;
    zoomRef.current = DEFAULT_ZOOM;
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = "100%";
    }
    draw3DNow();
  }

  function handlePhaseSliderChange(nextDeg: number) {
    setPhaseDeg(nextDeg);
    phaseRadRef.current = (nextDeg * Math.PI) / 180;
    if (phaseLabelRef.current) {
      phaseLabelRef.current.textContent = `${nextDeg}°`;
    }
    if (!isPlaying) {
      draw3DNow();
    }
  }

  const guide = useMemo(
    () => (activeMode ? buildModeIdentificationGuide(activeMode) : null),
    [activeMode]
  );

  if (!activeMode || !wg3D || !guide) {
    return null;
  }

  return (
    <section
      data-tour="field-visualizer"
      aria-label="Field Pattern Visualizer Mode ID Lab"
      className="no-print space-y-4 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      {/* Top Toolbar: Title, Mode Selector, Status Badge, Back Button */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-crisp)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[var(--border-crisp)]"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Waves className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                Field Pattern Visualizer · Mode ID Lab
              </h2>
              {wg3D.isEvanescent ? (
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[11px] font-semibold"
                    style={{
                      backgroundColor: "var(--warn-bg)",
                      color: "var(--warn)",
                    }}
                  >
                    <RfTerm term="Evanescent" /> — exponentially decaying along z
                  </span>
                ) : (
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[11px] font-semibold"
                    style={{
                      backgroundColor: "var(--prop-bg)",
                      color: "var(--prop-text)",
                    }}
                  >
                    <RfTerm term="Propagating" /> · <RfTerm term="λg" /> ={" "}
                    {((wg3D.lambdaG_m ?? 0) * 1e3).toFixed(2)} mm
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Analytical <RfTerm term="TE" />/<RfTerm term="TM" /> field distributions for{" "}
                <RfTerm term="a">{input.a_mm}</RfTerm> × <RfTerm term="b">{input.b_mm}</RfTerm> mm
                @ <RfTerm term="f">{input.f_GHz}</RfTerm> GHz
              </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <span>Mode:</span>
            <select
              aria-label="Select waveguide mode"
              value={activeMode.id}
              onChange={(e) => {
                const found = modes.find((m) => m.id === e.target.value);
                if (found) {
                  onSelectMode(found);
                }
              }}
              className="rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {modes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} · fc={m.fc_GHz.toFixed(3)} GHz ({m.status})
                </option>
              ))}
            </select>
          </label>

          {onBackToExplorer && (
            <button
              type="button"
              onClick={onBackToExplorer}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Mode Table</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls Bar: View Mode Switcher + Field / Layer Controls */}
      <div className="flex flex-col gap-3 rounded border border-[var(--border-crisp)] bg-[var(--toolbar-bg)] p-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="View Mode">
          {VIEW_MODE_TABS.map((tab) => {
            const isSelected = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setViewMode(tab.id)}
                title={tab.subtitle}
                className={`inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  isSelected
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border-crisp)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                {tab.id === "3d" && <Box className="h-3.5 w-3.5" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {viewMode === "3d" ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="3D Field Component"
              className="inline-flex rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-0.5"
            >
              {(
                [
                  { id: "E", label: "E-Field" },
                  { id: "H", label: "H-Field" },
                ] as const
              ).map((opt) => {
                const active = fieldQuantity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFieldQuantity(opt.id)}
                    className={`rounded-xs px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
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

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showWireframe}
                onChange={(e) => setShowWireframe(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Wireframe</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showVectors}
                onChange={(e) => setShowVectors(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Vector Overlay</span>
            </label>

            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Reset View</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <Layers className="h-3.5 w-3.5" />
              Layers:
            </span>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showE}
                onChange={(e) => setShowE(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span
                className="inline-block h-0.5 w-3.5 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
              <span>Show E-Field</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showH}
                onChange={(e) => setShowH(e.target.checked)}
                className="accent-[var(--prop)]"
              />
              <span
                className="inline-block h-0.5 w-3.5 border-t-2 border-dashed"
                style={{ borderColor: "var(--prop)" }}
              />
              <span>Show H-Field</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={showHeatmap}
                onChange={(e) => setShowHeatmap(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Show Intensity Heatmap</span>
            </label>
          </div>
        )}
      </div>

      {/* HiDPI Canvas Viewport */}
      <div
        ref={containerRef}
        className="flex flex-col items-center justify-center rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)]/50 p-2 xl:min-h-[460px]"
      >
        {viewMode === "3d" && (
          <div className="mb-2 flex w-full flex-col gap-2 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Play Wave</span>
                  </>
                )}
              </button>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                CST Rainbow Jet · Port 1 (<span style={{ color: "var(--warn)" }}>z = 0</span>)
              </span>
            </div>

            <div className="flex flex-1 items-center gap-3 sm:max-w-xs">
              <label
                htmlFor="waveguide-phase-slider"
                className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                Phase
              </label>
              <input
                ref={phaseSliderRef}
                id="waveguide-phase-slider"
                type="range"
                min={0}
                max={360}
                step={1}
                defaultValue={phaseDeg}
                onChange={(e) => handlePhaseSliderChange(Number(e.target.value))}
                aria-label="Wave propagation phase offset in degrees"
                className="w-full accent-[var(--accent)]"
              />
              <span
                ref={phaseLabelRef}
                className="w-10 shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]"
              >
                {phaseDeg}°
              </span>
            </div>
          </div>
        )}

        <div className="relative flex w-full items-center justify-center">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: `${cssWidth}px`, height: `${cssHeight}px` }}
            aria-label={
              viewMode === "3d"
                ? `${activeMode.id} 3D CST waveguide ${fieldQuantity}-field canvas`
                : `${activeMode.id} ${plane2D.toUpperCase()} field pattern canvas`
            }
            className={`max-w-full rounded border border-[var(--border-crisp)] ${
              viewMode === "3d"
                ? isDragging
                  ? "cursor-grabbing touch-none"
                  : "cursor-grab touch-none"
                : ""
            }`}
          />

          {viewMode === "3d" && (
            <div
              role="group"
              aria-label="3D Viewport Zoom Controls"
              className="absolute bottom-7 left-3 inline-flex items-center overflow-hidden rounded border border-[var(--border-crisp)] bg-[var(--bg-surface)]/92 shadow-xs backdrop-blur-xs"
            >
              <button
                type="button"
                onClick={() => applyZoom(zoomRef.current / 1.2)}
                aria-label="Zoom out 3D waveguide"
                title="Zoom Out"
                className="inline-flex h-7 w-7 items-center justify-center text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyZoom(DEFAULT_ZOOM)}
                aria-label="Reset zoom to 100%"
                title="Reset zoom (100%)"
                className="border-x border-[var(--border-crisp)] px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
              >
                <span ref={zoomLabelRef}>100%</span>
              </button>
              <button
                type="button"
                onClick={() => applyZoom(zoomRef.current * 1.2)}
                aria-label="Zoom in 3D waveguide"
                title="Zoom In"
                className="inline-flex h-7 w-7 items-center justify-center text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {viewMode !== "3d" && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-4 font-mono text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4"
                style={{ backgroundColor: "var(--accent)" }}
              />
              E-Field (solid)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block h-0.5 w-4 border-t-2 border-dashed"
                style={{ borderColor: "var(--prop)" }}
              />
              H-Field (dashed)
            </span>
            <span>⊙ Out of plane (+normal)</span>
            <span>⊗ Into plane (−normal)</span>
          </div>
        )}
      </div>

      {/* Beginner "How to Identify This Mode" Callout Card */}
      <div className="rounded border border-[var(--accent)]/35 bg-[var(--accent-soft)] p-4">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          <div className="space-y-1.5 text-xs">
            <h3 className="font-semibold uppercase tracking-[0.06em] text-[var(--text-primary)]">
              How to Identify This Mode ({activeMode.id})
            </h3>
            <p className="font-medium text-[var(--text-primary)]">{guide.headline}</p>
            <p className="leading-relaxed text-[var(--text-secondary)]">{guide.lobeSummary}</p>
            <p className="font-mono text-[11px] text-[var(--text-secondary)]">
              {guide.boundaryNote}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
});

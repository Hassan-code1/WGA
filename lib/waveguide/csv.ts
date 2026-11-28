import type { ModeRecord } from "./types";

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r\n]|^\s+[=+\-@]/;

/** Neutralizes spreadsheet formula injection and RFC-4180 quotes each CSV cell. */
export function sanitizeCsvCell(rawValue: string | number | null): string {
  const str = rawValue === null ? "" : String(rawValue);
  const safeStr = FORMULA_TRIGGER_RE.test(str) ? `'${str}` : str;
  const escaped = safeStr.replace(/"/g, '""');
  return `"${escaped}"`;
}

/** Builds an RFC-4180 compliant, formula-safe CSV string for the provided modes. */
export function buildModesCsv(
  modes: readonly ModeRecord[],
  rankMap: ReadonlyMap<string, number>
): string {
  const headers = [
    "Rank",
    "Mode",
    "Type",
    "fc (GHz)",
    "Status",
    "beta (rad/m)",
    "vp (m/s)",
    "vg (m/s)",
    "Z (Ohms)",
  ];

  const lines: string[] = [headers.map((h) => sanitizeCsvCell(h)).join(",")];

  for (let i = 0; i < modes.length; i++) {
    const m = modes[i];
    const rank = rankMap.get(m.id) ?? i + 1;
    const row = [
      sanitizeCsvCell(rank),
      sanitizeCsvCell(m.id),
      sanitizeCsvCell(m.type),
      sanitizeCsvCell(m.fc_GHz.toFixed(6)),
      sanitizeCsvCell(m.status),
      sanitizeCsvCell(m.beta !== null ? m.beta.toFixed(6) : "—"),
      sanitizeCsvCell(m.vp !== null ? m.vp.toExponential(6) : "—"),
      sanitizeCsvCell(m.vg !== null ? m.vg.toExponential(6) : "—"),
      sanitizeCsvCell(m.impedance !== null ? m.impedance.toFixed(4) : "—"),
    ];
    lines.push(row.join(","));
  }

  return lines.join("\r\n");
}

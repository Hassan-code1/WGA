"use client";

import { AlertTriangle, Loader2, Play, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { WaveguideInput, WaveguidePreset } from "@/lib/waveguide/types";

export interface PresetSyncSignal {
  preset: WaveguidePreset;
  seq: number;
}

interface InputFormProps {
  initialInput: WaveguideInput;
  isLoading: boolean;
  presetSync: PresetSyncSignal | null;
  onCustomEdit: () => void;
  onAnalyze: (input: WaveguideInput) => void;
}

interface FormDraft {
  a_mm: string;
  b_mm: string;
  f_GHz: string;
  m_max: string;
  n_max: string;
}

function parseStrictNumber(raw: string): number {
  return raw.trim() === "" ? Number.NaN : Number(raw);
}

function validateDraft(draft: FormDraft): {
  valid: boolean;
  parsed: WaveguideInput | null;
  error: string | null;
} {
  const a_mm = parseStrictNumber(draft.a_mm);
  const b_mm = parseStrictNumber(draft.b_mm);
  const f_GHz = parseStrictNumber(draft.f_GHz);
  const m_max = parseStrictNumber(draft.m_max);
  const n_max = parseStrictNumber(draft.n_max);

  if (!Number.isFinite(a_mm) || a_mm <= 0 || a_mm > 10000) {
    return {
      valid: false,
      parsed: null,
      error: "Broad wall a (mm) must be a finite number in (0, 10000].",
    };
  }
  if (!Number.isFinite(b_mm) || b_mm <= 0 || b_mm > 10000) {
    return {
      valid: false,
      parsed: null,
      error: "Narrow wall b (mm) must be a finite number in (0, 10000].",
    };
  }
  if (!Number.isFinite(f_GHz) || f_GHz <= 0 || f_GHz > 10000) {
    return {
      valid: false,
      parsed: null,
      error: "Operating frequency f (GHz) must be a finite number in (0, 10000].",
    };
  }
  if (!Number.isInteger(m_max) || m_max < 0 || m_max > 50) {
    return {
      valid: false,
      parsed: null,
      error: "m_max must be an integer between 0 and 50.",
    };
  }
  if (!Number.isInteger(n_max) || n_max < 0 || n_max > 50) {
    return {
      valid: false,
      parsed: null,
      error: "n_max must be an integer between 0 and 50.",
    };
  }
  if (m_max === 0 && n_max === 0) {
    return {
      valid: false,
      parsed: null,
      error: "At least one mode index (m_max or n_max) must be >= 1.",
    };
  }

  return {
    valid: true,
    parsed: { a_mm, b_mm, f_GHz, m_max, n_max },
    error: null,
  };
}

/** Precision RF geometry, operating frequency, and mode-index sweep workbench. */
export function InputForm({
  initialInput,
  isLoading,
  presetSync,
  onCustomEdit,
  onAnalyze,
}: InputFormProps) {
  const [draft, setDraft] = useState<FormDraft>({
    a_mm: String(initialInput.a_mm),
    b_mm: String(initialInput.b_mm),
    f_GHz: String(initialInput.f_GHz),
    m_max: String(initialInput.m_max),
    n_max: String(initialInput.n_max),
  });
  const [lastSyncedSeq, setLastSyncedSeq] = useState<number>(0);

  if (presetSync && presetSync.seq !== lastSyncedSeq) {
    setLastSyncedSeq(presetSync.seq);
    const currentM = parseStrictNumber(draft.m_max);
    const currentN = parseStrictNumber(draft.n_max);
    const safeM = Number.isInteger(currentM) && currentM >= 0 && currentM <= 50 ? currentM : 2;
    const safeN = Number.isInteger(currentN) && currentN >= 0 && currentN <= 50 ? currentN : 2;
    const nextM = safeM === 0 && safeN === 0 ? 2 : safeM;
    const nextN = safeM === 0 && safeN === 0 ? 2 : safeN;

    setDraft({
      a_mm: String(presetSync.preset.a_mm),
      b_mm: String(presetSync.preset.b_mm),
      f_GHz: String(presetSync.preset.f_GHz),
      m_max: String(nextM),
      n_max: String(nextN),
    });
  }

  const validation = validateDraft(draft);
  const aVal = parseStrictNumber(draft.a_mm);
  const bVal = parseStrictNumber(draft.b_mm);
  const showAspectWarning =
    Number.isFinite(aVal) && Number.isFinite(bVal) && aVal > 0 && bVal > 0 && aVal < bVal;

  function handleFieldChange(field: keyof FormDraft, value: string) {
    onCustomEdit();
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validation.valid || !validation.parsed || isLoading) {
      return;
    }
    onAnalyze(validation.parsed);
  }

  const inputClassName =
    "mt-1.5 w-full rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-3 py-2 font-mono text-sm tabular-nums text-[var(--text-primary)] transition-colors duration-150 focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/25";

  return (
    <section
      data-tour="input-panel"
      aria-label="Waveguide Parameters"
      className="print-surface rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
            Waveguide Geometry &amp; Sweep Bounds
          </h2>
        </div>

        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
          Air-filled rectangular guide · εᵣ = 1, μᵣ = 1
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="input-a-mm"
              className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Broad Wall a (mm)
            </label>
            <input
              id="input-a-mm"
              type="number"
              step="any"
              min="0.0001"
              max="10000"
              value={draft.a_mm}
              onChange={(e) => handleFieldChange("a_mm", e.target.value)}
              className={inputClassName}
              required
            />
          </div>

          <div>
            <label
              htmlFor="input-b-mm"
              className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Narrow Wall b (mm)
            </label>
            <input
              id="input-b-mm"
              type="number"
              step="any"
              min="0.0001"
              max="10000"
              value={draft.b_mm}
              onChange={(e) => handleFieldChange("b_mm", e.target.value)}
              className={inputClassName}
              required
            />
          </div>

          <div>
            <label
              htmlFor="input-f-ghz"
              className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Frequency f (GHz)
            </label>
            <input
              id="input-f-ghz"
              type="number"
              step="any"
              min="0.0001"
              max="10000"
              value={draft.f_GHz}
              onChange={(e) => handleFieldChange("f_GHz", e.target.value)}
              className={inputClassName}
              required
            />
          </div>

          <div>
            <label
              htmlFor="input-m-max"
              className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Max Index m (0–50)
            </label>
            <input
              id="input-m-max"
              type="number"
              step="1"
              min="0"
              max="50"
              value={draft.m_max}
              onChange={(e) => handleFieldChange("m_max", e.target.value)}
              className={inputClassName}
              required
            />
          </div>

          <div>
            <label
              htmlFor="input-n-max"
              className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Max Index n (0–50)
            </label>
            <input
              id="input-n-max"
              type="number"
              step="1"
              min="0"
              max="50"
              value={draft.n_max}
              onChange={(e) => handleFieldChange("n_max", e.target.value)}
              className={inputClassName}
              required
            />
          </div>

          <div className="no-print flex items-end">
            <button
              type="submit"
              disabled={!validation.valid || isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-fg)] transition-colors duration-150 hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Analyze</span>
                </>
              )}
            </button>
          </div>
        </div>

        {!validation.valid && validation.error && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-md border border-[var(--warn)]/40 bg-[var(--warn-bg)] px-3 py-2 text-xs font-medium text-[var(--warn)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{validation.error}</span>
          </div>
        )}

        {showAspectWarning && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span>
              Advisory: Broad wall <code className="font-mono font-semibold">a &lt; b</code> (
              <span className="font-mono tabular-nums">{aVal} mm &lt; {bVal} mm</span>). Standard
              rectangular waveguide convention defines{" "}
              <code className="font-mono font-semibold">a ≥ b</code> so{" "}
              <code className="font-mono font-semibold">TE10</code> is the dominant mode.
            </span>
          </div>
        )}
      </form>
    </section>
  );
}

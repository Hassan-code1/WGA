"use client";

import { AlertCircle, HelpCircle, RadioTower } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ComplexitySection } from "@/components/ComplexitySection";
import { InputForm, type PresetSyncSignal } from "@/components/InputForm";
import { ModesTable } from "@/components/ModesTable";
import { OnboardingTour, TOUR_STORAGE_KEY } from "@/components/OnboardingTour";
import { SearchFilterPanel } from "@/components/SearchFilterPanel";
import { SpectrumChart } from "@/components/SpectrumChart";
import { SummaryCards } from "@/components/SummaryCards";
import { ThemeToggle } from "@/components/ThemeProvider";
import { TopModesAndDegenerates } from "@/components/TopModesAndDegenerates";
import { WAVEGUIDE_PRESETS } from "@/lib/waveguide/constants";
import type { AnalysisResult, ModeRecord, WaveguideInput, WaveguidePreset } from "@/lib/waveguide/types";

const INITIAL_WR90_INPUT: WaveguideInput = {
  a_mm: 22.86,
  b_mm: 10.16,
  f_GHz: 10,
  m_max: 2,
  n_max: 2,
};

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading waveguide analysis">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-4"
          >
            <div className="skeleton-shimmer h-3 w-28 rounded" />
            <div className="skeleton-shimmer mt-3 h-7 w-24 rounded" />
            <div className="skeleton-shimmer mt-2 h-3 w-36 rounded" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="skeleton-shimmer h-56 rounded-lg border border-[var(--border-crisp)]" />
        <div className="skeleton-shimmer h-56 rounded-lg border border-[var(--border-crisp)]" />
      </div>
      <div className="skeleton-shimmer h-[360px] rounded-lg border border-[var(--border-crisp)]" />
    </div>
  );
}

export default function Home() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [filteredModes, setFilteredModes] = useState<ModeRecord[]>([]);
  const [analysisKey, setAnalysisKey] = useState<number>(0);
  const [filterResetKey, setFilterResetKey] = useState<number>(0);
  const [activePresetId, setActivePresetId] = useState<string>("WR-90");
  const [presetSync, setPresetSync] = useState<PresetSyncSignal | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);

  const requestIdRef = useRef<number>(0);
  const hasCheckedTourRef = useRef<boolean>(false);

  const runAnalysis = useCallback(async (payload: WaveguideInput) => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const body = (await response.json()) as AnalysisResult | { error?: string };
      if (requestId !== requestIdRef.current) {
        return;
      }

      if (!response.ok) {
        const message =
          "error" in body && typeof body.error === "string"
            ? body.error
            : `Analysis request failed with status ${response.status}`;
        setErrorMessage(message);
        return;
      }

      const analysis = body as AnalysisResult;
      setResult(analysis);
      setFilteredModes(analysis.modes);
      setAnalysisKey((prev) => prev + 1);
      setFilterResetKey((prev) => prev + 1);

      if (!hasCheckedTourRef.current) {
        hasCheckedTourRef.current = true;
        try {
          if (window.localStorage.getItem(TOUR_STORAGE_KEY) !== "true") {
            window.setTimeout(() => {
              setIsTourOpen(true);
            }, 250);
          }
        } catch {
          // Ignore storage errors in restricted environments.
        }
      }
    } catch {
      if (requestId === requestIdRef.current) {
        setErrorMessage("Network error while contacting /api/analyze. Please try again.");
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void runAnalysis(INITIAL_WR90_INPUT);
  }, [runAnalysis]);

  function handlePresetSelect(preset: WaveguidePreset) {
    if (isLoading) {
      return;
    }
    const mMax = result?.input.m_max ?? INITIAL_WR90_INPUT.m_max;
    const nMax = result?.input.n_max ?? INITIAL_WR90_INPUT.n_max;
    const nextM = mMax === 0 && nMax === 0 ? 2 : mMax;
    const nextN = mMax === 0 && nMax === 0 ? 2 : nMax;

    setActivePresetId(preset.id);
    setPresetSync((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
    void runAnalysis({
      a_mm: preset.a_mm,
      b_mm: preset.b_mm,
      f_GHz: preset.f_GHz,
      m_max: nextM,
      n_max: nextN,
    });
  }

  return (
    <div className="min-h-screen text-[var(--text-primary)]">
      <header className="print-surface sticky top-0 z-30 border-b border-[var(--border-crisp)] bg-[var(--bg-surface)]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[var(--border-crisp)]"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <RadioTower className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
                    Rectangular Waveguide Propagation Analyzer
                  </h1>
                  <span
                    className="rounded border border-[var(--border-crisp)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    ECT 307
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  TE/TM Modal Cutoff, Dispersion &amp; Impedance Instrument
                </p>
              </div>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Waveguide Presets">
              {WAVEGUIDE_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isLoading}
                    onClick={() => handlePresetSelect(preset)}
                    title={preset.description}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors duration-150 disabled:opacity-50 ${
                      isSelected
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border-crisp)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {preset.id}
                  </button>
                );
              })}
            </div>

            <div className="h-4 w-px bg-[var(--border-crisp)]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setIsTourOpen(true)}
              aria-label="Start interactive product tour"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Tour</span>
            </button>

            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        {result && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] px-4 py-2 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            <span>
              ACTIVE SWEEP:{" "}
              <strong className="text-[var(--text-primary)]">
                {result.input.a_mm} × {result.input.b_mm} mm
              </strong>{" "}
              @{" "}
              <strong className="text-[var(--text-primary)]">{result.input.f_GHz} GHz</strong>
            </span>
            <span>
              BOUNDS: m ≤ {result.input.m_max}, n ≤ {result.input.n_max} ·{" "}
              {result.totalModes} modes computed
            </span>
          </div>
        )}

        <InputForm
          initialInput={INITIAL_WR90_INPUT}
          isLoading={isLoading}
          presetSync={presetSync}
          onCustomEdit={() => setActivePresetId("")}
          onAnalyze={(nextInput) => {
            void runAnalysis(nextInput);
          }}
        />

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[var(--warn)]/40 bg-[var(--warn-bg)] px-4 py-3 text-sm font-medium text-[var(--warn)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {!result && isLoading && <DashboardSkeleton />}

        {result && (
          <>
            <SummaryCards
              result={result}
              onLoadDefaultPreset={() => handlePresetSelect(WAVEGUIDE_PRESETS[0])}
            />

            <TopModesAndDegenerates result={result} />

            <SpectrumChart
              key={`chart-${analysisKey}`}
              modes={result.modes}
              operatingFrequencyGHz={result.input.f_GHz}
            />

            <SearchFilterPanel
              key={filterResetKey}
              modes={result.modes}
              matchedCount={filteredModes.length}
              onFilteredModesChange={setFilteredModes}
            />

            <ModesTable
              modes={filteredModes}
              allModes={result.modes}
              input={result.input}
              onResetFilter={() => {
                setFilteredModes(result.modes);
                setFilterResetKey((prev) => prev + 1);
              }}
            />

            <ComplexitySection
              totalModes={result.totalModes}
              metrics={result.metrics}
            />
          </>
        )}
      </main>

      <OnboardingTour isOpen={isTourOpen} onClose={() => setIsTourOpen(false)} />
    </div>
  );
}

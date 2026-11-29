"use client";

import { AlertCircle } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ComplexitySection } from "@/components/ComplexitySection";
import { FormulaSheet } from "@/components/FormulaSheet";
import { GeometryDock } from "@/components/GeometryDock";
import type { PresetSyncSignal } from "@/components/InputForm";
import { ModesTable } from "@/components/ModesTable";
import { PrintGeometrySummary } from "@/components/PrintGeometrySummary";
import { SearchFilterPanel } from "@/components/SearchFilterPanel";
import { SummaryCards } from "@/components/SummaryCards";
import { TopModesAndDegenerates } from "@/components/TopModesAndDegenerates";
import { WorkbenchHeader } from "@/components/WorkbenchHeader";
import { WorkflowTabs } from "@/components/WorkflowTabs";
import { TOUR_STORAGE_KEY, WAVEGUIDE_PRESETS } from "@/lib/waveguide/constants";
import type {
  AnalysisResult,
  ModeRecord,
  WaveguideInput,
  WaveguidePreset,
} from "@/lib/waveguide/types";
import type { WorkflowStepId } from "@/lib/waveguide/workflow";

function SpectrumChartSkeleton() {
  return (
    <section
      aria-label="Loading Cutoff Frequency Spectrum Chart"
      className="flex h-full min-h-[340px] flex-col p-4 sm:p-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="skeleton-shimmer h-4 w-64 rounded" />
        <div className="skeleton-shimmer h-4 w-56 rounded" />
      </div>
      <div className="skeleton-shimmer mt-3 min-h-[268px] w-full flex-1 rounded border border-[var(--border-crisp)]" />
    </section>
  );
}

function FieldPatternSkeleton() {
  return (
    <section
      aria-label="Loading Field Pattern Visualizer"
      className="space-y-4 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-col gap-3 border-b border-[var(--border-crisp)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-4 w-64 rounded" />
          <div className="skeleton-shimmer h-3 w-52 rounded" />
        </div>
        <div className="skeleton-shimmer h-8 w-48 rounded" />
      </div>
      <div className="skeleton-shimmer h-11 w-full rounded border border-[var(--border-crisp)]" />
      <div className="skeleton-shimmer h-[380px] w-full rounded border border-[var(--border-crisp)]" />
      <div className="skeleton-shimmer h-20 w-full rounded border border-[var(--border-crisp)]" />
    </section>
  );
}

function RfNetworkLabSkeleton() {
  return (
    <section
      aria-label="Loading RF Network Lab"
      className="space-y-5 rounded-lg border border-[var(--border-crisp)] bg-[var(--bg-surface)] p-5"
    >
      <div className="flex flex-col gap-3 border-b border-[var(--border-crisp)] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-4 w-60 rounded" />
          <div className="skeleton-shimmer h-3 w-72 rounded" />
        </div>
        <div className="skeleton-shimmer h-8 w-40 rounded" />
      </div>
      <div className="grid grid-cols-1 gap-4 rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] p-4 md:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="skeleton-shimmer h-20 rounded border border-[var(--border-crisp)]" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          <div className="skeleton-shimmer h-[320px] xl:h-[350px] rounded-md border border-[var(--border-crisp)]" />
          <div className="skeleton-shimmer h-[300px] xl:h-[330px] rounded-md border border-[var(--border-crisp)]" />
        </div>
        <div className="skeleton-shimmer h-[540px] xl:h-[620px] rounded-md border border-[var(--border-crisp)] xl:col-span-5" />
      </div>
    </section>
  );
}

const SpectrumChart = dynamic(
  () => import("@/components/SpectrumChart").then((m) => m.SpectrumChart),
  { ssr: false, loading: () => <SpectrumChartSkeleton /> }
);

const FieldPatternViewer = dynamic(
  () => import("@/components/FieldPatternViewer").then((m) => m.FieldPatternViewer),
  { ssr: false, loading: () => <FieldPatternSkeleton /> }
);

const RfNetworkLab = dynamic(
  () => import("@/components/RfNetworkLab").then((m) => m.RfNetworkLab),
  { ssr: false, loading: () => <RfNetworkLabSkeleton /> }
);

const OnboardingTour = dynamic(
  () => import("@/components/OnboardingTour").then((m) => m.OnboardingTour),
  { ssr: false }
);

const MAX_ANALYSIS_CACHE_SIZE = 32;
const analysisCache = new Map<string, AnalysisResult>();

function getAnalysisCacheKey(input: WaveguideInput): string {
  return `${input.a_mm}|${input.b_mm}|${input.f_GHz}|${input.m_max}|${input.n_max}`;
}

function setCachedAnalysis(key: string, value: AnalysisResult): void {
  if (analysisCache.has(key)) {
    analysisCache.delete(key);
  } else if (analysisCache.size >= MAX_ANALYSIS_CACHE_SIZE) {
    const oldestKey = analysisCache.keys().next().value;
    if (oldestKey !== undefined) {
      analysisCache.delete(oldestKey);
    }
  }
  analysisCache.set(key, value);
}

const INITIAL_WR90_INPUT: WaveguideInput = {
  a_mm: 22.86,
  b_mm: 10.16,
  f_GHz: 10,
  m_max: 2,
  n_max: 2,
};

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading waveguide analysis">
      <div className="overflow-hidden rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)]">
        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] xl:grid-cols-[300px_1fr] 2xl:grid-cols-[330px_1fr]">
          <div className="divide-y divide-[var(--border-crisp)] border-b border-[var(--border-crisp)] lg:border-b-0 lg:border-r">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="px-4 py-3.5">
                <div className="skeleton-shimmer h-3 w-28 rounded" />
                <div className="skeleton-shimmer mt-2.5 h-6 w-24 rounded" />
                <div className="skeleton-shimmer mt-2 h-3 w-36 rounded" />
              </div>
            ))}
          </div>
          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="skeleton-shimmer h-4 w-56 rounded" />
              <div className="skeleton-shimmer h-4 w-48 rounded" />
            </div>
            <div className="skeleton-shimmer mt-3 h-[280px] w-full rounded border border-[var(--border-crisp)]" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="skeleton-shimmer h-56 rounded-lg border border-[var(--border-crisp)]" />
        <div className="skeleton-shimmer h-56 rounded-lg border border-[var(--border-crisp)]" />
      </div>
    </div>
  );
}

export default function Home() {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [filteredModes, setFilteredModes] = useState<ModeRecord[]>([]);
  const [selectedModeId, setSelectedModeId] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<WorkflowStepId>("overview");
  const [isMobileDockOpen, setIsMobileDockOpen] = useState<boolean>(false);
  const [analysisKey, setAnalysisKey] = useState<number>(0);
  const [filterResetKey, setFilterResetKey] = useState<number>(0);
  const [activePresetId, setActivePresetId] = useState<string>("WR-90");
  const [presetSync, setPresetSync] = useState<PresetSyncSignal | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isTourOpen, setIsTourOpen] = useState<boolean>(false);
  const [hasMountedTour, setHasMountedTour] = useState<boolean>(false);

  const requestIdRef = useRef<number>(0);
  const hasCheckedTourRef = useRef<boolean>(false);
  const latestInputRef = useRef<WaveguideInput>(INITIAL_WR90_INPUT);
  const isLoadingRef = useRef<boolean>(true);
  const resultModesRef = useRef<readonly ModeRecord[]>([]);

  isLoadingRef.current = isLoading;
  if (result) {
    latestInputRef.current = result.input;
    resultModesRef.current = result.modes;
  }

  const applyAnalysisResult = useCallback((analysis: AnalysisResult) => {
    setResult(analysis);
    setFilteredModes(analysis.modes);
    setSelectedModeId((prevId) => {
      if (prevId && analysis.modes.some((m) => m.id === prevId)) {
        return prevId;
      }
      return analysis.dominantMode?.id ?? analysis.modes[0]?.id ?? null;
    });
    setAnalysisKey((prev) => prev + 1);
    setFilterResetKey((prev) => prev + 1);
  }, []);

  const runAnalysis = useCallback(
    async (payload: WaveguideInput) => {
      const requestId = ++requestIdRef.current;
      const cacheKey = getAnalysisCacheKey(payload);
      const cached = analysisCache.get(cacheKey);

      if (cached) {
        // Refresh LRU order and resolve instantaneously without a network call
        analysisCache.delete(cacheKey);
        analysisCache.set(cacheKey, cached);
        setErrorMessage(null);
        setIsLoading(false);
        applyAnalysisResult(cached);
        return;
      }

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
        setCachedAnalysis(cacheKey, analysis);
        applyAnalysisResult(analysis);
      } catch {
        if (requestId === requestIdRef.current) {
          setErrorMessage("Network error while contacting /api/analyze. Please try again.");
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [applyAnalysisResult]
  );

  useEffect(() => {
    void runAnalysis(INITIAL_WR90_INPUT);
  }, [runAnalysis]);

  useEffect(() => {
    if (isLoading || result === null || hasCheckedTourRef.current) {
      return;
    }

    let completed = false;
    try {
      completed = window.localStorage.getItem(TOUR_STORAGE_KEY) === "true";
    } catch {
      // Ignore storage errors in restricted environments.
    }

    if (completed) {
      hasCheckedTourRef.current = true;
      return;
    }

    const timer = window.setTimeout(() => {
      hasCheckedTourRef.current = true;
      setHasMountedTour(true);
      setIsTourOpen(true);
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isLoading, result]);

  const handlePresetSelect = useCallback(
    (preset: WaveguidePreset) => {
      if (isLoadingRef.current) {
        return;
      }
      const mMax = latestInputRef.current.m_max;
      const nMax = latestInputRef.current.n_max;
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
    },
    [runAnalysis]
  );

  const handleLoadDefaultPreset = useCallback(() => {
    handlePresetSelect(WAVEGUIDE_PRESETS[0]);
  }, [handlePresetSelect]);

  const handleAnalyze = useCallback(
    (nextInput: WaveguideInput) => {
      void runAnalysis(nextInput);
    },
    [runAnalysis]
  );

  const handleToggleMobileDock = useCallback(() => {
    setIsMobileDockOpen((prev) => !prev);
  }, []);

  const handleCustomEdit = useCallback(() => {
    setActivePresetId("");
  }, []);

  const handleOpenTour = useCallback(() => {
    setHasMountedTour(true);
    setIsTourOpen(true);
  }, []);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  const handleResetFilter = useCallback(() => {
    setFilteredModes([...resultModesRef.current]);
    setFilterResetKey((prev) => prev + 1);
  }, []);

  const handleSelectMode = useCallback((mode: ModeRecord) => {
    setSelectedModeId(mode.id);
  }, []);

  const handleBackToExplorer = useCallback(() => {
    setActiveStep("explorer");
  }, []);

  const handleViewFields = useCallback((mode: ModeRecord) => {
    setSelectedModeId(mode.id);
    setActiveStep("field-patterns");
  }, []);

  const handlePrepareTourTarget = useCallback((target: string) => {
    if (target === "input-panel") {
      setIsMobileDockOpen(true);
    } else if (target === "summary-cards" || target === "spectrum-chart") {
      setActiveStep("overview");
    } else if (target === "search-panel" || target === "modes-table") {
      setActiveStep("explorer");
    } else if (target === "field-visualizer") {
      setActiveStep("field-patterns");
    } else if (target === "sparam-vswr" || target === "smith-chart") {
      setActiveStep("rf-network");
    }
  }, []);

  const handleCloseTour = useCallback(() => {
    setIsTourOpen(false);
    setActiveStep("overview");
  }, []);

  const selectedMode = useMemo(() => {
    if (!result) {
      return null;
    }
    return (
      result.modes.find((m) => m.id === selectedModeId) ??
      result.dominantMode ??
      result.modes[0] ??
      null
    );
  }, [result, selectedModeId]);

  return (
    <div className="min-h-screen text-[var(--text-primary)]">
      <WorkbenchHeader
        activePresetId={activePresetId}
        isLoading={isLoading}
        onSelectPreset={handlePresetSelect}
        onOpenTour={handleOpenTour}
        onPrint={handlePrint}
      />

      <div className="mx-auto flex w-full max-w-[2200px] flex-col gap-5 px-4 py-5 sm:px-6 lg:flex-row lg:items-start lg:gap-6 lg:px-6 xl:px-8 2xl:px-10">
        <GeometryDock
          initialInput={INITIAL_WR90_INPUT}
          result={result}
          isLoading={isLoading}
          presetSync={presetSync}
          isMobileExpanded={isMobileDockOpen}
          onToggleMobileExpanded={handleToggleMobileDock}
          onCustomEdit={handleCustomEdit}
          onAnalyze={handleAnalyze}
        />

        <main className="min-w-0 flex-1 space-y-5">
          <WorkflowTabs activeStep={activeStep} onSelectStep={setActiveStep} />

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
              <PrintGeometrySummary result={result} activePresetId={activePresetId} />

              {/* Stage 1: Overview & Cutoff Spectrum — remains visible in @media print */}
              <div
                id="panel-overview"
                role="tabpanel"
                aria-labelledby="tab-overview"
                tabIndex={0}
                className={`${
                  activeStep === "overview" ? "space-y-5" : "hidden print:block print:space-y-5"
                } rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]`}
              >
                <div className="print-surface overflow-hidden rounded-md border border-[var(--border-crisp)] bg-[var(--bg-surface)]">
                  <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] xl:grid-cols-[300px_1fr] 2xl:grid-cols-[330px_1fr]">
                    <div className="border-b border-[var(--border-crisp)] lg:border-b-0 lg:border-r">
                      <SummaryCards
                        result={result}
                        onLoadDefaultPreset={handleLoadDefaultPreset}
                      />
                    </div>

                    <div className="min-w-0">
                      {activeStep === "overview" && (
                        <SpectrumChart
                          key={`chart-${analysisKey}`}
                          modes={result.modes}
                          operatingFrequencyGHz={result.input.f_GHz}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <TopModesAndDegenerates result={result} />

                <FormulaSheet />
              </div>

              {/* Stage 2: Mode Explorer & Propagation Parameters — remains visible in @media print */}
              <div
                id="panel-explorer"
                role="tabpanel"
                aria-labelledby="tab-explorer"
                tabIndex={0}
                className={`${
                  activeStep === "explorer" ? "space-y-5" : "hidden print:block print:space-y-5"
                } rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]`}
              >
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
                  onResetFilter={handleResetFilter}
                  onViewFields={handleViewFields}
                />

                <ComplexitySection
                  totalModes={result.totalModes}
                  metrics={result.metrics}
                />
              </div>

              {/* Step 3: Field Patterns (Mode ID Lab) */}
              <div
                id="panel-field-patterns"
                role="tabpanel"
                aria-labelledby="tab-field-patterns"
                tabIndex={0}
                hidden={activeStep !== "field-patterns"}
                className="no-print rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {activeStep === "field-patterns" && (
                  <FieldPatternViewer
                    modes={result.modes}
                    input={result.input}
                    selectedMode={selectedMode}
                    onSelectMode={handleSelectMode}
                    onBackToExplorer={handleBackToExplorer}
                    isActive={activeStep === "field-patterns"}
                  />
                )}
              </div>

              {/* Step 4: RF Network Lab (S-Params, VSWR, Smith) */}
              <div
                id="panel-rf-network"
                role="tabpanel"
                aria-labelledby="tab-rf-network"
                tabIndex={0}
                hidden={activeStep !== "rf-network"}
                className="no-print rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {activeStep === "rf-network" && (
                  <RfNetworkLab
                    result={result}
                    selectedMode={selectedMode}
                    onSelectMode={handleSelectMode}
                  />
                )}
              </div>
            </>
          )}
        </main>
      </div>

      {hasMountedTour && (
        <OnboardingTour
          isOpen={isTourOpen}
          onClose={handleCloseTour}
          onBeforeStepTarget={handlePrepareTourTarget}
        />
      )}
    </div>
  );
}

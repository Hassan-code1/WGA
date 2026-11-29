"use client";

import { HelpCircle, Printer } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeProvider";
import { WAVEGUIDE_PRESETS } from "@/lib/waveguide/constants";
import type { WaveguidePreset } from "@/lib/waveguide/types";

interface WorkbenchHeaderProps {
  activePresetId: string;
  isLoading: boolean;
  onSelectPreset: (preset: WaveguidePreset) => void;
  onOpenTour: () => void;
  onPrint: () => void;
}

/** Persistent CST Studio Suite-style top ribbon bar with wvmodule branding, WR presets, tour, print, and theme controls. */
export function WorkbenchHeader({
  activePresetId,
  isLoading,
  onSelectPreset,
  onOpenTour,
  onPrint,
}: WorkbenchHeaderProps) {
  return (
    <header className="print-surface sticky top-0 z-30 border-b border-[var(--header-border)] bg-[var(--header-bg)] text-[var(--header-fg)] shadow-xs print:border-[var(--border-crisp)]">
      <div className="mx-auto flex w-full max-w-[2200px] flex-col gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-6 xl:px-8 2xl:px-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-9 w-9" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-base font-bold tracking-tight text-white sm:text-lg print:text-[var(--text-primary)]">
                  wvmodule
                </h1>
                <span className="rounded border border-white/25 bg-white/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-white print:border-[var(--border-crisp)] print:bg-[var(--accent-soft)] print:text-[var(--accent)]">
                  RF Lab
                </span>
              </div>
              <p className="text-[11px] text-[var(--header-muted)] print:text-[var(--text-secondary)]">
                Rectangular Waveguide Propagation &amp; RF Lab
              </p>
            </div>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Waveguide Presets">
            {WAVEGUIDE_PRESETS.map((preset) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isLoading}
                  aria-pressed={isSelected}
                  onClick={() => onSelectPreset(preset)}
                  title={preset.description}
                  className={`rounded border px-2.5 py-1 font-mono text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--header-bg)] disabled:opacity-50 ${
                    isSelected
                      ? "border-white bg-white text-[#0F4C75] shadow-xs dark:border-[var(--accent)] dark:bg-[var(--accent)] dark:text-[var(--accent-fg)]"
                      : "border-white/20 bg-white/10 text-white hover:border-white/40 hover:bg-[var(--header-bg-hover)]"
                  }`}
                >
                  {preset.id}
                </button>
              );
            })}
          </div>

          <div className="mx-1 h-4 w-px bg-white/20" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenTour}
            aria-label="Start interactive product tour"
            className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:border-white/40 hover:bg-[var(--header-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--header-bg)]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-white" />
            <span>? Tour</span>
          </button>

          <button
            type="button"
            onClick={onPrint}
            aria-label="Print or save waveguide analysis report"
            title="Print / Save Report"
            className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:border-white/40 hover:bg-[var(--header-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--header-bg)]"
          >
            <Printer className="h-3.5 w-3.5 text-white" />
            <span className="hidden sm:inline">Print Report</span>
          </button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

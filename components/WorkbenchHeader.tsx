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

/** Persistent CST Studio Suite-style top ribbon bar with wvmodule branding, WR presets, GitHub link, tour, print, and theme controls. */
export function WorkbenchHeader({
  activePresetId,
  isLoading,
  onSelectPreset,
  onOpenTour,
  onPrint,
}: WorkbenchHeaderProps) {
  return (
    <header className="print-surface sticky top-0 z-30 border-b border-[var(--header-border)] bg-[var(--header-bg)] text-[var(--header-fg)] shadow-xs print:border-[var(--border-crisp)]">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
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

          <a
            href="https://github.com/Hassan-code1"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Connect on GitHub"
            title="Connect on GitHub"
            className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:border-white/40 hover:bg-[var(--header-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--header-bg)]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="h-3.5 w-3.5 text-white"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
              />
            </svg>
            <span className="hidden sm:inline">GitHub</span>
          </a>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

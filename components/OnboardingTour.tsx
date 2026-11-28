"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TOUR_STORAGE_KEY } from "@/lib/waveguide/constants";

export { TOUR_STORAGE_KEY };

interface TourStep {
  target: string;
  title: string;
  description: string;
}

const TOUR_STEPS: readonly TourStep[] = [
  {
    target: "input-panel",
    title: "Welcome to wvmodule · Geometry & Presets",
    description:
      "Welcome to the wvmodule RF engineering workbench. Pick WR-90, WR-137, or WR-62 presets in the top bar—or enter custom dimensions a, b, operating frequency f, and mode limits (m, n) in this Geometry Control Dock. Check the Live Design Status strip below for the single-mode bandwidth [fc1, fc2].",
  },
  {
    target: "summary-cards",
    title: "Stage 1 · Propagation Parameters & Metrics",
    description:
      "Inspect the dominant mode, propagating-to-total mode count, and extreme phase and group velocities (vp, vg) with one-click clipboard copy.",
  },
  {
    target: "spectrum-chart",
    title: "Stage 1 · Cutoff Spectrum",
    description:
      "See how the dashed operating frequency reference line separates propagating modes (fc < f, green) from evanescent modes (fc ≥ f, slate).",
  },
  {
    target: "search-panel",
    title: "Stage 2 · Mode Explorer & Filter Engine",
    description:
      "Combine prefix mode search (TE, TM, TE1) with custom Binary Search frequency and range filters, export formula-safe CSVs, or click View Fields on any table row to inspect its fields.",
  },
  {
    target: "field-visualizer",
    title: "Stage 3 · 3D & 2D Maxwell Field Visualizer",
    description:
      "Explore Maxwell E/H field distributions in the interactive 3D Block CST View or across 2D XY Cross-Section, XZ Top, and YZ Side slices, toggle vectors or heatmaps, and use the Mode ID guide to count (m, n) lobes.",
  },
  {
    target: "sparam-vswr",
    title: "Stage 4 · S-Parameters & VSWR Sweep",
    description:
      "Analyze frequency-swept S11 and S21 with the dB / Linear scale toggle, adjust waveguide section length L and load presets, and verify matching against the VSWR = 2.0 threshold line.",
  },
  {
    target: "smith-chart",
    title: "Stage 4 · Interactive Smith Chart",
    description:
      "Inspect the swept Γin(f) impedance locus and operating-frequency marker on the custom SVG Smith Chart, and hover along the curve for live normalized impedance z = r + jx readouts.",
  },
];

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  isOpen: boolean;
  onClose: () => void;
  onBeforeStepTarget?: (target: string) => void;
}

/**
 * Interactive 7-step tab-aware spotlight tour with keyboard navigation, focus trapping,
 * viewport-safe popover placement, and persistent localStorage completion state.
 */
export function OnboardingTour({ isOpen, onClose, onBeforeStepTarget }: OnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [popoverHeight, setPopoverHeight] = useState<number>(240);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 800,
  });

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  const safeStepIndex = Math.min(Math.max(stepIndex, 0), TOUR_STEPS.length - 1);
  const currentStep = TOUR_STEPS[safeStepIndex];

  const markCompletedAndClose = useCallback(() => {
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "true");
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    setStepIndex(0);
    setTargetRect(null);
    onClose();
  }, [onClose]);

  const measureTarget = useCallback(() => {
    if (!isOpen || typeof window === "undefined") {
      return;
    }

    setViewport({ width: window.innerWidth, height: window.innerHeight });

    if (popoverRef.current) {
      const measuredHeight = popoverRef.current.getBoundingClientRect().height;
      if (measuredHeight > 0) {
        setPopoverHeight(Math.round(measuredHeight));
      }
    }

    const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setTargetRect(null);
      return;
    }

    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [isOpen, currentStep.target]);

  // Capture focus before tour opens and restore cleanly when tour closes.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      wasOpenRef.current = true;
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const prevEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prevEl && prevEl.isConnected) {
        window.requestAnimationFrame(() => {
          prevEl.focus();
        });
      }
    }
  }, [isOpen]);

  // Switch active tab if needed, wait for DOM render, scroll into view, and measure target.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    onBeforeStepTarget?.(currentStep.target);

    let cancelled = false;
    let rafId = 0;
    let settleTimer = 0;
    let attempts = 0;
    const maxAttempts = 20;

    const locateAndSpotlight = () => {
      if (cancelled) {
        return;
      }

      const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.target}"]`);
      if (!el && attempts < maxAttempts) {
        attempts += 1;
        rafId = window.requestAnimationFrame(locateAndSpotlight);
        return;
      }

      if (el) {
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView({
          behavior: reducedMotion ? "auto" : "smooth",
          block: "center",
          inline: "nearest",
        });
      }

      rafId = window.requestAnimationFrame(() => {
        if (cancelled) {
          return;
        }
        measureTarget();
        popoverRef.current?.focus({ preventScroll: true });
      });

      settleTimer = window.setTimeout(() => {
        if (!cancelled) {
          measureTarget();
        }
      }, 280);
    };

    const tickTimer = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(locateAndSpotlight);
    }, 16);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);

    return () => {
      cancelled = true;
      window.clearTimeout(tickTimer);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [isOpen, currentStep.target, measureTarget, onBeforeStepTarget]);

  // Keyboard navigation (Escape, ArrowRight, ArrowLeft) & focus trapping inside popover.
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        markCompletedAndClose();
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        if (safeStepIndex < TOUR_STEPS.length - 1) {
          setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1));
        } else {
          markCompletedAndClose();
        }
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setStepIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (event.key === "Tab" && popoverRef.current) {
        const focusables = popoverRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) {
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, safeStepIndex, markCompletedAndClose]);

  if (!isOpen) {
    return null;
  }

  const isMobile = viewport.width < 640;
  const popoverWidth = Math.min(380, viewport.width - 24);
  const safeHeight = Math.min(popoverHeight, viewport.height - 32);
  const padding = 6;

  let popoverTop = Math.max(16, (viewport.height - safeHeight) / 2);
  let popoverLeft = Math.max(12, (viewport.width - popoverWidth) / 2);

  if (targetRect && !isMobile) {
    const spaceBelow = viewport.height - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const spaceRight = viewport.width - (targetRect.left + targetRect.width);
    const spaceLeft = targetRect.left;

    if (spaceBelow >= safeHeight + 20) {
      popoverTop = targetRect.top + targetRect.height + 14;
      popoverLeft = Math.max(
        16,
        Math.min(viewport.width - popoverWidth - 16, targetRect.left)
      );
    } else if (spaceAbove >= safeHeight + 20) {
      popoverTop = Math.max(16, targetRect.top - safeHeight - 14);
      popoverLeft = Math.max(
        16,
        Math.min(viewport.width - popoverWidth - 16, targetRect.left)
      );
    } else if (spaceRight >= popoverWidth + 24) {
      popoverLeft = targetRect.left + targetRect.width + 16;
      popoverTop = Math.max(
        16,
        Math.min(viewport.height - safeHeight - 16, targetRect.top + 12)
      );
    } else if (spaceLeft >= popoverWidth + 24) {
      popoverLeft = targetRect.left - popoverWidth - 16;
      popoverTop = Math.max(
        16,
        Math.min(viewport.height - safeHeight - 16, targetRect.top + 12)
      );
    } else {
      popoverTop = Math.max(16, viewport.height - safeHeight - 16);
      popoverLeft = Math.max(16, (viewport.width - popoverWidth) / 2);
    }
  } else if (isMobile) {
    popoverTop = Math.max(16, viewport.height - safeHeight - 16);
    popoverLeft = Math.max(12, (viewport.width - popoverWidth) / 2);
  }

  // Clamp spotlight ring within viewport bounds so tall/wide sections never overflow.
  const highlightTop = targetRect ? Math.max(4, targetRect.top - padding) : 0;
  const highlightLeft = targetRect ? Math.max(4, targetRect.left - padding) : 0;
  const highlightBottom = targetRect
    ? Math.min(viewport.height - 4, targetRect.top + targetRect.height + padding)
    : 0;
  const highlightRight = targetRect
    ? Math.min(viewport.width - 4, targetRect.left + targetRect.width + padding)
    : 0;

  return (
    <div
      className="no-print fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      {targetRect && highlightBottom > highlightTop && highlightRight > highlightLeft ? (
        <div
          aria-hidden="true"
          onClick={markCompletedAndClose}
          className="fixed inset-0 cursor-default"
        >
          <div
            className="pointer-events-none fixed rounded-lg transition-all duration-150"
            style={{
              top: highlightTop,
              left: highlightLeft,
              width: highlightRight - highlightLeft,
              height: highlightBottom - highlightTop,
              boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.55)",
              border: "2px solid var(--accent)",
            }}
          />
        </div>
      ) : (
        <div
          aria-hidden="true"
          onClick={markCompletedAndClose}
          className="fixed inset-0"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.55)" }}
        />
      )}

      <div
        ref={popoverRef}
        tabIndex={-1}
        style={{
          top: `${popoverTop}px`,
          left: `${popoverLeft}px`,
          width: `${popoverWidth}px`,
        }}
        className="fixed z-10 max-h-[calc(100vh-32px)] overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl focus:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Step {safeStepIndex + 1} of {TOUR_STEPS.length}
            </span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {TOUR_STEPS.map((step, idx) => (
                <span
                  key={step.target}
                  className="h-1.5 rounded-full transition-all duration-150"
                  style={{
                    width: idx === safeStepIndex ? "16px" : "6px",
                    backgroundColor:
                      idx === safeStepIndex ? "var(--accent)" : "var(--border-strong)",
                  }}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={markCompletedAndClose}
            aria-label="Close tour"
            className="rounded p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3
          id="onboarding-tour-title"
          className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]"
        >
          {currentStep.title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {currentStep.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-crisp)] pt-3">
          <button
            type="button"
            onClick={markCompletedAndClose}
            className="rounded px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
              disabled={safeStepIndex === 0}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            {safeStepIndex < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1))
                }
                className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-fg)] transition-colors duration-150 hover:bg-[var(--accent-hover)]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={markCompletedAndClose}
                className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-fg)] transition-colors duration-150 hover:bg-[var(--accent-hover)]"
              >
                <span>Finish</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

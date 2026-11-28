"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export const TOUR_STORAGE_KEY = "waveguide_tour_completed_v1";

interface TourStep {
  target: string;
  title: string;
  description: string;
}

const TOUR_STEPS: readonly TourStep[] = [
  {
    target: "input-panel",
    title: "Standard Presets & Geometry",
    description:
      "Select WR-90, WR-137, or WR-62 presets in the top bar—or enter custom dimensions a, b, operating frequency f, and mode index limits (m, n) to sweep.",
  },
  {
    target: "summary-cards",
    title: "Key Propagation Metrics",
    description:
      "Inspect the dominant mode, propagating-to-total ratio, and extreme phase/group velocities (vp, vg) with one-click clipboard copy.",
  },
  {
    target: "spectrum-chart",
    title: "Cutoff Frequency Spectrum",
    description:
      "Compare every mode's cutoff fc against the dashed operating frequency line—propagating modes sit below f while evanescent modes remain above it.",
  },
  {
    target: "search-panel",
    title: "Custom DSA Search & Filter",
    description:
      "Query exact mode names via linear scan (O(N)) or slice cutoff thresholds and intervals using custom Binary Search (O(log N + k)).",
  },
  {
    target: "modes-table",
    title: "Export & Complexity Telemetry",
    description:
      "Copy individual mode parameters, export formula-safe CSV reports, print a clean datasheet PDF, and inspect live Merge Sort metrics below.",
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
}

/**
 * Interactive 5-step spotlight tour with keyboard navigation, focus trapping,
 * viewport-collision fallback, and persistent localStorage completion state.
 */
export function OnboardingTour({ isOpen, onClose }: OnboardingTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 800,
  });

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const safeStepIndex = Math.min(Math.max(stepIndex, 0), TOUR_STEPS.length - 1);
  const currentStep = TOUR_STEPS[safeStepIndex];

  const markCompletedAndClose = useCallback(() => {
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "true");
    } catch {
      // Ignore storage errors in restricted contexts.
    }
    setStepIndex(0);
    onClose();
  }, [onClose]);

  const measureTarget = useCallback(() => {
    if (!isOpen || typeof window === "undefined") {
      return;
    }

    setViewport({ width: window.innerWidth, height: window.innerHeight });

    const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.target}"]`);
    if (!el) {
      setTargetRect(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    setTargetRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
  }, [isOpen, currentStep.target]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.target}"]`);
    if (el) {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "center",
      });
    }

    const rafId = window.requestAnimationFrame(() => {
      measureTarget();
      popoverRef.current?.focus();
    });
    const settleTimer = window.setTimeout(measureTarget, 220);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [isOpen, currentStep.target, measureTarget]);

  useEffect(() => {
    if (!isOpen) {
      previousFocusRef.current?.focus?.();
      previousFocusRef.current = null;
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
  const popoverWidth = Math.min(360, viewport.width - 24);
  const estimatedPopoverHeight = 220;
  const padding = 6;

  let popoverTop = Math.max(16, (viewport.height - estimatedPopoverHeight) / 2);
  let popoverLeft = Math.max(12, (viewport.width - popoverWidth) / 2);

  if (targetRect && !isMobile) {
    const spaceBelow = viewport.height - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    if (spaceBelow >= estimatedPopoverHeight + 20) {
      popoverTop = targetRect.top + targetRect.height + 14;
    } else if (spaceAbove >= estimatedPopoverHeight + 20) {
      popoverTop = Math.max(16, targetRect.top - estimatedPopoverHeight - 14);
    } else {
      popoverTop = Math.max(
        16,
        Math.min(viewport.height - estimatedPopoverHeight - 16, targetRect.top + 16)
      );
    }

    popoverLeft = Math.max(
      16,
      Math.min(viewport.width - popoverWidth - 16, targetRect.left)
    );
  } else if (isMobile) {
    popoverTop = Math.max(16, viewport.height - estimatedPopoverHeight - 20);
    popoverLeft = Math.max(12, (viewport.width - popoverWidth) / 2);
  }

  return (
    <div
      className="no-print fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      {targetRect ? (
        <div
          aria-hidden="true"
          onClick={markCompletedAndClose}
          className="fixed inset-0 cursor-default"
        >
          <div
            className="pointer-events-none fixed rounded-lg transition-all duration-150"
            style={{
              top: Math.max(4, targetRect.top - padding),
              left: Math.max(4, targetRect.left - padding),
              width: Math.min(viewport.width - 8, targetRect.width + padding * 2),
              height: targetRect.height + padding * 2,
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
        className="fixed z-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 shadow-2xl focus:outline-none"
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

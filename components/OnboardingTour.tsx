"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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
  borderRadius: number;
}

interface OnboardingTourProps {
  isOpen: boolean;
  onClose: () => void;
  onBeforeStepTarget?: (target: string) => void;
}

const TARGET_MOUNT_TIMEOUT_MS = 1500;
const FADE_DURATION_MS = 200;
const MORPH_DURATION_MS = 320;
const CONTENT_FADE_MS = 150;
const MORPH_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
const EDGE_MARGIN = 16;
const SPOTLIGHT_PADDING = 6;
const POPOVER_GAP = 14;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotionSnapshot(): boolean {
  return false;
}

function readTargetBorderRadius(el: HTMLElement): number {
  try {
    const raw = window.getComputedStyle(el).borderRadius;
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(16, Math.max(8, Math.round(parsed + 4)));
    }
  } catch {
    // Fallback to default spotlight radius.
  }
  return 10;
}

function isOutsideComfortableViewport(rect: DOMRect, vw: number, vh: number): boolean {
  const topComfort = Math.min(84, vh * 0.14);
  const bottomComfort = 32;
  const sideComfort = 16;
  const availableHeight = vh - topComfort - bottomComfort;

  if (rect.height <= availableHeight) {
    return (
      rect.top < topComfort ||
      rect.bottom > vh - bottomComfort ||
      rect.left < sideComfort ||
      rect.right > vw - sideComfort
    );
  }

  return rect.top < 24 || rect.top > vh * 0.45 || rect.bottom < vh * 0.4;
}

function isRectEqual(a: TargetRect | null, b: TargetRect): boolean {
  if (!a) {
    return false;
  }
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5 &&
    a.borderRadius === b.borderRadius
  );
}

/**
 * Interactive 7-step tab-aware spotlight tour with smooth morphing cutout,
 * race-free lazy-tab synchronization, scroll-locked tracking, keyboard navigation,
 * focus trapping, reduced-motion support, and persistent localStorage completion state.
 */
export function OnboardingTour({ isOpen, onClose, onBeforeStepTarget }: OnboardingTourProps) {
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotionSnapshot
  );

  const [isRendered, setIsRendered] = useState<boolean>(isOpen);
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [isMorphing, setIsMorphing] = useState<boolean>(false);
  const [hasRevealedOnce, setHasRevealedOnce] = useState<boolean>(false);
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [popoverHeight, setPopoverHeight] = useState<number>(240);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1200,
    height: 800,
  });

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const isClosingRef = useRef<boolean>(false);
  const hasOpenedRevealRef = useRef<boolean>(false);
  const closeTimerRef = useRef<number>(0);
  const prefersReducedMotionRef = useRef<boolean>(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;

  const safeStepIndex = Math.min(Math.max(stepIndex, 0), TOUR_STEPS.length - 1);
  const currentStep = TOUR_STEPS[safeStepIndex];

  const restorePreviousFocus = useCallback(() => {
    const prevEl = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prevEl && prevEl.isConnected) {
      window.requestAnimationFrame(() => {
        prevEl.focus();
      });
    }
  }, []);

  const markCompletedAndClose = useCallback(() => {
    if (isClosingRef.current) {
      return;
    }
    isClosingRef.current = true;

    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "true");
    } catch {
      // Ignore storage errors in restricted contexts.
    }

    window.clearTimeout(closeTimerRef.current);
    setIsMorphing(false);
    setIsVisible(false);

    const exitDelay = prefersReducedMotionRef.current ? 0 : FADE_DURATION_MS;
    if (exitDelay === 0) {
      setIsRendered(false);
      setStepIndex(0);
      setTargetRect(null);
      setHasRevealedOnce(false);
      isClosingRef.current = false;
      onClose();
      return;
    }

    closeTimerRef.current = window.setTimeout(() => {
      setIsRendered(false);
      setStepIndex(0);
      setTargetRect(null);
      setHasRevealedOnce(false);
      isClosingRef.current = false;
      onClose();
    }, exitDelay);
  }, [onClose]);

  // Manage open/close lifecycle, fade transitions, and focus restoration.
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      window.clearTimeout(closeTimerRef.current);
      wasOpenRef.current = true;
      isClosingRef.current = false;
      hasOpenedRevealRef.current = false;
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      setStepIndex(0);
      setTargetRect(null);
      setIsMorphing(false);
      setIsVisible(false);
      setHasRevealedOnce(false);
      setIsRendered(true);
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      if (!isClosingRef.current && isRendered) {
        isClosingRef.current = true;
        window.clearTimeout(closeTimerRef.current);
        setIsMorphing(false);
        setIsVisible(false);

        const exitDelay = prefersReducedMotionRef.current ? 0 : FADE_DURATION_MS;
        if (exitDelay === 0) {
          setIsRendered(false);
          setStepIndex(0);
          setTargetRect(null);
          setHasRevealedOnce(false);
          isClosingRef.current = false;
        } else {
          closeTimerRef.current = window.setTimeout(() => {
            setIsRendered(false);
            setStepIndex(0);
            setTargetRect(null);
            setHasRevealedOnce(false);
            isClosingRef.current = false;
          }, exitDelay);
        }
      }
    }
  }, [isOpen, isRendered]);

  useEffect(() => {
    if (!isRendered) {
      restorePreviousFocus();
    }
  }, [isRendered, restorePreviousFocus]);

  useEffect(() => {
    return () => {
      window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Switch active tab if needed, wait for lazy mount, scroll comfortably, and lock tracking.
  useEffect(() => {
    if (!isRendered || !isOpen || isClosingRef.current) {
      return;
    }

    const isInitialReveal = !hasOpenedRevealRef.current;
    if (!isInitialReveal && !prefersReducedMotionRef.current) {
      setIsMorphing(true);
    }

    onBeforeStepTarget?.(currentStep.target);

    let cancelled = false;
    let waitRafId = 0;
    let revealRafId = 0;
    let measureRafId = 0;
    let safetyTimerId = 0;
    let morphTimerId = 0;
    let lastScrollTimestamp = 0;

    let mutationObserver: MutationObserver | null = null;
    let waiterResizeObserver: ResizeObserver | null = null;
    let targetResizeObserver: ResizeObserver | null = null;
    let popoverResizeObserver: ResizeObserver | null = null;
    let trackingActive = false;
    let activeTargetEl: HTMLElement | null = null;

    const ensurePopoverFocus = () => {
      const popover = popoverRef.current;
      if (!popover) {
        return;
      }
      if (!document.activeElement || !popover.contains(document.activeElement)) {
        popover.focus({ preventScroll: true });
      }
    };

    const measureTargetAndPopover = (el: HTMLElement | null) => {
      if (cancelled || isClosingRef.current) {
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport((prev) => (prev.width === vw && prev.height === vh ? prev : { width: vw, height: vh }));

      if (popoverRef.current) {
        const measuredHeight = Math.round(popoverRef.current.getBoundingClientRect().height);
        if (measuredHeight > 0) {
          setPopoverHeight((prev) => (prev === measuredHeight ? prev : measuredHeight));
        }
      }

      if (!el || !el.isConnected) {
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      const nextRect: TargetRect = {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        borderRadius: readTargetBorderRadius(el),
      };

      setTargetRect((prev) => (isRectEqual(prev, nextRect) ? prev : nextRect));
    };

    const scheduleMeasure = () => {
      if (cancelled || measureRafId !== 0) {
        return;
      }
      measureRafId = window.requestAnimationFrame(() => {
        measureRafId = 0;
        if (cancelled) {
          return;
        }
        // Re-query if detached (e.g. dynamic re-render).
        if (!activeTargetEl || !activeTargetEl.isConnected) {
          activeTargetEl = document.querySelector<HTMLElement>(
            `[data-tour="${currentStep.target}"]`
          );
        }
        measureTargetAndPopover(activeTargetEl);
      });
    };

    const scheduleMorphSettle = (delayMs: number) => {
      window.clearTimeout(morphTimerId);
      if (prefersReducedMotionRef.current) {
        setIsMorphing(false);
        return;
      }
      morphTimerId = window.setTimeout(() => {
        if (cancelled) {
          return;
        }
        const elapsedSinceScroll = performance.now() - lastScrollTimestamp;
        if (lastScrollTimestamp > 0 && elapsedSinceScroll < 110) {
          scheduleMorphSettle(110 - elapsedSinceScroll);
          return;
        }
        setIsMorphing(false);
      }, delayMs);
    };

    const handleScroll = () => {
      lastScrollTimestamp = performance.now();
      scheduleMeasure();
    };

    const handleUserScrollOrResize = () => {
      setIsMorphing(false);
      scheduleMeasure();
    };

    const attachTracking = (el: HTMLElement | null) => {
      if (trackingActive || cancelled) {
        return;
      }
      trackingActive = true;
      activeTargetEl = el;

      if (el && typeof ResizeObserver !== "undefined") {
        targetResizeObserver = new ResizeObserver(() => {
          scheduleMeasure();
        });
        targetResizeObserver.observe(el);
      }

      if (popoverRef.current && typeof ResizeObserver !== "undefined") {
        popoverResizeObserver = new ResizeObserver(() => {
          scheduleMeasure();
        });
        popoverResizeObserver.observe(popoverRef.current);
      }

      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("resize", handleUserScrollOrResize, { passive: true });
      window.addEventListener("wheel", handleUserScrollOrResize, { passive: true });
      window.addEventListener("touchmove", handleUserScrollOrResize, { passive: true });
    };

    const revealIfInitial = () => {
      if (!isInitialReveal || hasOpenedRevealRef.current) {
        ensurePopoverFocus();
        return;
      }
      hasOpenedRevealRef.current = true;
      revealRafId = window.requestAnimationFrame(() => {
        if (cancelled) {
          return;
        }
        setIsVisible(true);
        setHasRevealedOnce(true);
        ensurePopoverFocus();
      });
    };

    const cleanupWaiters = () => {
      window.cancelAnimationFrame(waitRafId);
      waitRafId = 0;
      window.clearTimeout(safetyTimerId);
      safetyTimerId = 0;
      mutationObserver?.disconnect();
      mutationObserver = null;
      waiterResizeObserver?.disconnect();
      waiterResizeObserver = null;
    };

    const onTargetReady = (el: HTMLElement) => {
      cleanupWaiters();
      if (cancelled) {
        return;
      }

      const rect = el.getBoundingClientRect();
      if (isOutsideComfortableViewport(rect, window.innerWidth, window.innerHeight)) {
        el.scrollIntoView({
          behavior: prefersReducedMotionRef.current ? "auto" : "smooth",
          block: "center",
          inline: "nearest",
        });
      }

      measureTargetAndPopover(el);
      attachTracking(el);
      revealIfInitial();

      if (!isInitialReveal) {
        scheduleMorphSettle(MORPH_DURATION_MS + 20);
      }
    };

    const tryResolveTarget = () => {
      if (cancelled) {
        return;
      }
      const el = document.querySelector<HTMLElement>(`[data-tour="${currentStep.target}"]`);
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          onTargetReady(el);
          return;
        }
        // Element exists but currently has zero box size; observe its resize as well.
        if (typeof ResizeObserver !== "undefined" && !waiterResizeObserver) {
          waiterResizeObserver = new ResizeObserver(() => {
            scheduleWaitCheck();
          });
          waiterResizeObserver.observe(el);
        }
      }
    };

    const scheduleWaitCheck = () => {
      if (cancelled || waitRafId !== 0) {
        return;
      }
      waitRafId = window.requestAnimationFrame(() => {
        waitRafId = 0;
        tryResolveTarget();
      });
    };

    if (typeof MutationObserver !== "undefined" && document.body) {
      mutationObserver = new MutationObserver(() => {
        scheduleWaitCheck();
      });
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "class", "style", "data-tour"],
      });
    }

    safetyTimerId = window.setTimeout(() => {
      cleanupWaiters();
      if (cancelled) {
        return;
      }
      const fallbackEl = document.querySelector<HTMLElement>(
        `[data-tour="${currentStep.target}"]`
      );
      if (fallbackEl) {
        const rect = fallbackEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          onTargetReady(fallbackEl);
          return;
        }
      }
      setTargetRect(null);
      measureTargetAndPopover(null);
      attachTracking(null);
      revealIfInitial();
      if (!isInitialReveal) {
        scheduleMorphSettle(MORPH_DURATION_MS + 20);
      }
    }, TARGET_MOUNT_TIMEOUT_MS);

    scheduleWaitCheck();

    return () => {
      cancelled = true;
      cleanupWaiters();
      window.cancelAnimationFrame(revealRafId);
      window.cancelAnimationFrame(measureRafId);
      window.clearTimeout(morphTimerId);
      targetResizeObserver?.disconnect();
      popoverResizeObserver?.disconnect();
      if (trackingActive) {
        window.removeEventListener("scroll", handleScroll, true);
        window.removeEventListener("resize", handleUserScrollOrResize);
        window.removeEventListener("wheel", handleUserScrollOrResize);
        window.removeEventListener("touchmove", handleUserScrollOrResize);
      }
    };
  }, [isRendered, isOpen, currentStep.target, onBeforeStepTarget]);

  // Keyboard navigation (Escape, ArrowRight, ArrowLeft) & focus trapping inside popover.
  useEffect(() => {
    if (!isRendered || !isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isClosingRef.current) {
        return;
      }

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
  }, [isRendered, isOpen, safeStepIndex, markCompletedAndClose]);

  if (!isRendered) {
    return null;
  }

  const isMobile = viewport.width < 640;
  const popoverWidth = Math.min(380, Math.max(240, viewport.width - EDGE_MARGIN * 2));
  const maxPopoverHeight = Math.max(160, viewport.height - EDGE_MARGIN * 2);
  const safeHeight = Math.min(popoverHeight, maxPopoverHeight);

  // Clamp spotlight cutout within viewport bounds so tall/wide sections never overflow.
  const highlightTop = targetRect ? Math.max(4, targetRect.top - SPOTLIGHT_PADDING) : 0;
  const highlightLeft = targetRect ? Math.max(4, targetRect.left - SPOTLIGHT_PADDING) : 0;
  const highlightBottom = targetRect
    ? Math.min(viewport.height - 4, targetRect.top + targetRect.height + SPOTLIGHT_PADDING)
    : 0;
  const highlightRight = targetRect
    ? Math.min(viewport.width - 4, targetRect.left + targetRect.width + SPOTLIGHT_PADDING)
    : 0;
  const highlightWidth = Math.max(0, highlightRight - highlightLeft);
  const highlightHeight = Math.max(0, highlightBottom - highlightTop);
  const hasSpotlight = targetRect !== null && highlightWidth > 0 && highlightHeight > 0;

  const clampLeft = (x: number) =>
    Math.max(EDGE_MARGIN, Math.min(viewport.width - popoverWidth - EDGE_MARGIN, x));
  const clampTop = (y: number) =>
    Math.max(EDGE_MARGIN, Math.min(viewport.height - safeHeight - EDGE_MARGIN, y));

  let popoverTop = clampTop((viewport.height - safeHeight) / 2);
  let popoverLeft = clampLeft((viewport.width - popoverWidth) / 2);

  if (hasSpotlight) {
    const spaceBelow = viewport.height - highlightBottom - EDGE_MARGIN;
    const spaceAbove = highlightTop - EDGE_MARGIN;
    const spaceRight = viewport.width - highlightRight - EDGE_MARGIN;
    const spaceLeft = highlightLeft - EDGE_MARGIN;

    if (spaceBelow >= safeHeight + POPOVER_GAP) {
      popoverTop = highlightBottom + POPOVER_GAP;
      popoverLeft = clampLeft(highlightLeft);
    } else if (spaceAbove >= safeHeight + POPOVER_GAP) {
      popoverTop = highlightTop - safeHeight - POPOVER_GAP;
      popoverLeft = clampLeft(highlightLeft);
    } else if (!isMobile && spaceRight >= popoverWidth + POPOVER_GAP) {
      popoverLeft = highlightRight + POPOVER_GAP;
      popoverTop = clampTop(highlightTop + 8);
    } else if (!isMobile && spaceLeft >= popoverWidth + POPOVER_GAP) {
      popoverLeft = highlightLeft - popoverWidth - POPOVER_GAP;
      popoverTop = clampTop(highlightTop + 8);
    } else {
      popoverTop = viewport.height - safeHeight - EDGE_MARGIN;
      popoverLeft = (viewport.width - popoverWidth) / 2;
    }

    popoverTop = clampTop(popoverTop);
    popoverLeft = clampLeft(popoverLeft);
  }

  const fadeMs = prefersReducedMotion ? 0 : FADE_DURATION_MS;
  const morphMs = prefersReducedMotion || !isMorphing ? 0 : MORPH_DURATION_MS;
  const progressMs = prefersReducedMotion ? 0 : MORPH_DURATION_MS;
  const contentFadeMs = prefersReducedMotion || !hasRevealedOnce ? 0 : CONTENT_FADE_MS;
  const progressPercent = ((safeStepIndex + 1) / TOUR_STEPS.length) * 100;

  return (
    <div
      className={`no-print fixed inset-0 z-50 ${isVisible ? "" : "pointer-events-none"}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <style>{`
        @keyframes wvTourContentFade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .wv-tour-content-fade {
            animation: none !important;
          }
        }
      `}</style>

      {/* Single persistent morphing spotlight backdrop */}
      <div
        aria-hidden="true"
        onClick={markCompletedAndClose}
        className="fixed inset-0 cursor-default"
        style={{
          opacity: isVisible ? 1 : 0,
          transition: `opacity ${fadeMs}ms ease-out`,
        }}
      >
        <div
          className="pointer-events-none fixed"
          style={{
            top: hasSpotlight ? highlightTop : Math.round(viewport.height / 2),
            left: hasSpotlight ? highlightLeft : Math.round(viewport.width / 2),
            width: hasSpotlight ? highlightWidth : 0,
            height: hasSpotlight ? highlightHeight : 0,
            borderRadius: hasSpotlight ? `${targetRect.borderRadius}px` : "0px",
            border: hasSpotlight ? "2px solid var(--accent)" : "0px solid transparent",
            boxShadow: hasSpotlight
              ? "0 0 0 4px var(--accent-soft), 0 0 0 9999px rgba(15, 23, 42, 0.55)"
              : "0 0 0 9999px rgba(15, 23, 42, 0.55)",
            transition: morphMs > 0 ? `all ${morphMs}ms ${MORPH_EASING}` : "none",
          }}
        />
      </div>

      {/* Persistent fluid popover card */}
      <div
        ref={popoverRef}
        tabIndex={-1}
        style={{
          width: `${popoverWidth}px`,
          transform: `translate3d(${Math.round(popoverLeft)}px, ${Math.round(popoverTop)}px, 0)`,
          opacity: isVisible ? 1 : 0,
          transition: `transform ${morphMs}ms ${MORPH_EASING}, opacity ${fadeMs}ms ease`,
          willChange: "transform, opacity",
        }}
        className="fixed top-0 left-0 z-10 max-h-[calc(100vh-32px)] overflow-y-auto overflow-x-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl focus:outline-none"
      >
        {/* Top animated progress bar */}
        <div className="h-0.5 w-full bg-[var(--bg-surface-2)]" aria-hidden="true">
          <div
            className="h-full bg-[var(--accent)]"
            style={{
              width: `${progressPercent}%`,
              transition:
                progressMs > 0 ? `width ${progressMs}ms ${MORPH_EASING}` : "none",
            }}
          />
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Step {safeStepIndex + 1} of {TOUR_STEPS.length}
              </span>
              <div className="flex items-center gap-1" aria-hidden="true">
                {TOUR_STEPS.map((step, idx) => (
                  <span
                    key={step.target}
                    className="h-1.5 rounded-full"
                    style={{
                      width: idx === safeStepIndex ? "16px" : "6px",
                      backgroundColor:
                        idx === safeStepIndex ? "var(--accent)" : "var(--border-strong)",
                      opacity: idx === safeStepIndex ? 1 : 0.7,
                      transition:
                        progressMs > 0
                          ? `width ${progressMs}ms ${MORPH_EASING}, background-color ${progressMs}ms ease, opacity ${progressMs}ms ease`
                          : "none",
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

          <div
            key={currentStep.target}
            className="wv-tour-content-fade"
            style={{
              animation:
                contentFadeMs > 0 ? `wvTourContentFade ${contentFadeMs}ms ease-out` : "none",
            }}
          >
            <h3
              id="onboarding-tour-title"
              className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]"
            >
              {currentStep.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {currentStep.description}
            </p>
          </div>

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
    </div>
  );
}

"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lookupRfTerm } from "@/lib/waveguide/glossary";

interface RfTermProps {
  /** Key or alias in lib/waveguide/glossary.ts */
  term: string;
  /** Optional custom inline label; defaults to `term`. */
  children?: React.ReactNode;
  /** Optional additional classes on the inline trigger span. */
  className?: string;
  /** Set to false when nested inside an interactive control (e.g. button) to avoid nested focusables. */
  focusable?: boolean;
}

interface PopoverCoords {
  top: number;
  left: number;
  placement: "top" | "bottom";
}

const POPOVER_MAX_WIDTH = 240;
const VIEWPORT_MARGIN = 8;
const TRIGGER_GAP = 6;

/**
 * Lightweight hover/focus-only inline RF glossary term wrapper.
 * Renders zero popover DOM until hovered or focused, and portals to document.body
 * with viewport-edge clamping so tooltips near sidebars or headers never clip.
 */
export function RfTerm({ term, children, className = "", focusable = true }: RfTermProps) {
  const entry = lookupRfTerm(term);
  const tooltipId = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") {
      return;
    }

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(POPOVER_MAX_WIDTH, vw - VIEWPORT_MARGIN * 2);

    const centerX = rect.left + rect.width / 2;
    const rawLeft = centerX - width / 2;
    const left = Math.max(VIEWPORT_MARGIN, Math.min(vw - width - VIEWPORT_MARGIN, rawLeft));

    // Prefer placing above the term unless too close to the top bar
    const estimatedHeight = 96;
    const canPlaceAbove = rect.top >= estimatedHeight + TRIGGER_GAP + VIEWPORT_MARGIN;
    const placement: "top" | "bottom" =
      canPlaceAbove || vh - rect.bottom < estimatedHeight ? "top" : "bottom";

    const top = placement === "top" ? rect.top - TRIGGER_GAP : rect.bottom + TRIGGER_GAP;
    setCoords({ top, left, placement });
  }, []);

  const handleOpen = useCallback(() => {
    updatePosition();
    setIsOpen(true);
  }, [updatePosition]);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    const onScrollOrResize = () => {
      updatePosition();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  if (!entry) {
    return <span className={className}>{children ?? term}</span>;
  }

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={focusable ? 0 : undefined}
        aria-describedby={isOpen ? tooltipId : undefined}
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={focusable ? handleOpen : undefined}
        onBlur={focusable ? handleClose : undefined}
        className={`inline border-b border-dotted border-current/40 cursor-help print:border-none ${className}`}
      >
        {children ?? term}
      </span>

      {isOpen &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            id={tooltipId}
            role="tooltip"
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transform: coords.placement === "top" ? "translateY(-100%)" : "translateY(0)",
              maxWidth: `${POPOVER_MAX_WIDTH}px`,
            }}
            className="no-print pointer-events-none fixed z-50 block rounded-sm border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-left text-xs normal-case tracking-normal text-[var(--text-primary)] shadow-md"
          >
            <span className="block font-sans text-[11px] font-bold leading-snug text-[var(--text-primary)]">
              {entry.fullName}
            </span>
            <span className="mt-0.5 block font-sans text-[11px] font-normal leading-snug text-[var(--text-secondary)]">
              {entry.description}
            </span>
            {entry.unit && (
              <span className="mt-1 inline-block rounded border border-[var(--border-crisp)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                Unit: {entry.unit}
              </span>
            )}
          </span>,
          document.body
        )}
    </>
  );
}

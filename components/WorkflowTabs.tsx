"use client";

import { Activity, BarChart3, Binary, Compass, Waves } from "lucide-react";
import { useRef } from "react";
import { WORKFLOW_STEPS, type WorkflowStepId } from "@/lib/waveguide/workflow";

interface WorkflowTabsProps {
  activeStep: WorkflowStepId;
  onSelectStep: (step: WorkflowStepId) => void;
}

const STEP_ICONS: Record<WorkflowStepId, React.ComponentType<{ className?: string }>> = {
  overview: BarChart3,
  explorer: Binary,
  "field-patterns": Waves,
  "rf-network": Compass,
};

/**
 * Accessible 4-stage RF designer workflow tablist with Left/Right/Home/End keyboard
 * navigation, roving tabIndex, and high-contrast focus rings.
 */
export function WorkflowTabs({ activeStep, onSelectStep }: WorkflowTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % WORKFLOW_STEPS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + WORKFLOW_STEPS.length) % WORKFLOW_STEPS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = WORKFLOW_STEPS.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextStep = WORKFLOW_STEPS[nextIndex];
    onSelectStep(nextStep.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <nav aria-label="Waveguide Engineering Workflow" className="no-print">
      <div
        role="tablist"
        aria-label="Analysis Workflow Stages"
        className="grid grid-cols-1 gap-1.5 rounded-md border border-[var(--border-crisp)] bg-[var(--toolbar-bg)] p-1 sm:grid-cols-2 lg:grid-cols-4"
      >
        {WORKFLOW_STEPS.map((step, index) => {
          const isSelected = activeStep === step.id;
          const Icon = STEP_ICONS[step.id] ?? Activity;

          return (
            <button
              key={step.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`tab-${step.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`panel-${step.id}`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectStep(step.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={`group flex items-start gap-2.5 rounded-sm border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--toolbar-bg)] ${
                isSelected
                  ? "border-[var(--border-crisp)] border-t-2 border-t-[var(--accent)] bg-[var(--bg-surface)] shadow-xs"
                  : "border-transparent bg-transparent hover:border-[var(--border-crisp)] hover:bg-[var(--bg-surface)]/65"
              }`}
            >
              <span
                className={`mt-0.5 flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-sm font-mono text-[11px] font-bold transition-colors ${
                  isSelected
                    ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border border-[var(--border-crisp)] bg-[var(--bg-surface)] text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                }`}
              >
                {step.stepNumber}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {step.title}
                  </span>
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
                    }`}
                  />
                </div>
                <span className="mt-0.5 block truncate font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  {step.badge}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

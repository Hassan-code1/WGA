import { findDegenerateModes, mergeSort } from "./algorithms";
import { generateModes } from "./physics";
import type { AnalysisResult, ModeRecord, WaveguideInput } from "./types";

const RELATIVE_TIE_EPSILON = 1e-12;

/**
 * Orchestrates mode generation, custom Merge Sort, degeneracy detection,
 * and propagation extreme extraction into a complete AnalysisResult.
 */
export function analyzeWaveguide(input: WaveguideInput): AnalysisResult {
  const generatedModes = generateModes(input);
  const { sorted, comparisons, sortTimeMs } = mergeSort(generatedModes);
  const degenerateGroups = findDegenerateModes(sorted);

  let teCount = 0;
  let tmCount = 0;
  let propagatingCount = 0;

  let maxVp = -Infinity;
  let highestVpModes: ModeRecord[] = [];

  let minVg = Infinity;
  let lowestVgModes: ModeRecord[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const mode = sorted[i];

    if (mode.type === "TE") {
      teCount++;
    } else {
      tmCount++;
    }

    if (mode.status === "Propagating" && mode.vp !== null && mode.vg !== null) {
      propagatingCount++;

      if (highestVpModes.length === 0 || mode.vp > maxVp * (1 + RELATIVE_TIE_EPSILON)) {
        maxVp = mode.vp;
        highestVpModes = [mode];
      } else if (Math.abs(mode.vp - maxVp) <= maxVp * RELATIVE_TIE_EPSILON) {
        highestVpModes.push(mode);
      }

      if (lowestVgModes.length === 0 || mode.vg < minVg * (1 - RELATIVE_TIE_EPSILON)) {
        minVg = mode.vg;
        lowestVgModes = [mode];
      } else if (Math.abs(mode.vg - minVg) <= minVg * RELATIVE_TIE_EPSILON) {
        lowestVgModes.push(mode);
      }
    }
  }

  return {
    input,
    modes: sorted,
    totalModes: sorted.length,
    teCount,
    tmCount,
    dominantMode: sorted.length > 0 ? sorted[0] : null,
    firstFiveModes: sorted.slice(0, 5),
    degenerateGroups,
    propagatingCount,
    highestVpModes,
    lowestVgModes,
    metrics: {
      sortAlgorithm: "Merge Sort",
      sortTimeMs,
      comparisons,
    },
  };
}

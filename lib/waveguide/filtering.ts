import {
  findModesBelowFrequency,
  findModesInRange,
  searchModesByPrefix,
} from "./algorithms";
import type { ModeRecord } from "./types";

export interface ModeFilterCriteria {
  modeQuery: string;
  belowFreq: string;
  rangeLow: string;
  rangeHigh: string;
}

export interface ModeFilterOutput {
  filtered: ModeRecord[];
  isRangeInvalid: boolean;
  isBelowActive: boolean;
  isRangeActive: boolean;
  isModeActive: boolean;
}

/**
 * Composable AND filter pipeline powered exclusively by custom DSA routines
 * (findModesBelowFrequency, findModesInRange, searchModesByPrefix).
 */
export function filterModesPipeline(
  sortedModes: readonly ModeRecord[],
  criteria: ModeFilterCriteria
): ModeFilterOutput {
  let result: ModeRecord[] = sortedModes.slice();

  const belowTrimmed = criteria.belowFreq.trim();
  const belowVal = Number(belowTrimmed);
  const isBelowActive =
    belowTrimmed !== "" && Number.isFinite(belowVal) && belowVal > 0;

  if (isBelowActive) {
    result = findModesBelowFrequency(result, belowVal);
  }

  const lowTrimmed = criteria.rangeLow.trim();
  const highTrimmed = criteria.rangeHigh.trim();
  const isRangeActive = lowTrimmed !== "" || highTrimmed !== "";
  let isRangeInvalid = false;

  if (isRangeActive) {
    const low = lowTrimmed !== "" ? Number(lowTrimmed) : 0;
    const high = highTrimmed !== "" ? Number(highTrimmed) : Number.POSITIVE_INFINITY;
    const lowInvalid = lowTrimmed !== "" && !Number.isFinite(low);
    const highInvalid = highTrimmed !== "" && !Number.isFinite(high);

    if (lowInvalid || highInvalid) {
      result = [];
    } else if (low > high) {
      isRangeInvalid = true;
      result = [];
    } else {
      result = findModesInRange(result, low, high);
    }
  }

  const modeTrimmed = criteria.modeQuery.trim();
  const isModeActive = modeTrimmed !== "";
  if (isModeActive) {
    result = searchModesByPrefix(result, modeTrimmed);
  }

  return {
    filtered: result,
    isRangeInvalid,
    isBelowActive,
    isRangeActive,
    isModeActive,
  };
}

import { DEGENERACY_EPSILON } from "./constants";
import type { DegenerateGroup, ModeRecord } from "./types";

/** Output of the custom Merge Sort pass including instrumentation metrics. */
export interface MergeSortResult {
  sorted: ModeRecord[];
  comparisons: number;
  sortTimeMs: number;
}

/**
 * Custom stable Merge Sort ordering modes ascending by fc_GHz.
 * Uses <= on comparison to preserve original order (TEmn before TMmn).
 * Complexity: O(N log N) time, O(N) auxiliary space.
 */
export function mergeSort(modes: readonly ModeRecord[]): MergeSortResult {
  const startTime = performance.now();
  let comparisons = 0;

  function sortSlice(arr: readonly ModeRecord[]): ModeRecord[] {
    if (arr.length <= 1) {
      return arr.slice();
    }

    const mid = Math.floor(arr.length / 2);
    const left = sortSlice(arr.slice(0, mid));
    const right = sortSlice(arr.slice(mid));

    return merge(left, right);
  }

  function merge(left: readonly ModeRecord[], right: readonly ModeRecord[]): ModeRecord[] {
    const merged: ModeRecord[] = new Array<ModeRecord>(left.length + right.length);
    let i = 0;
    let j = 0;
    let k = 0;

    while (i < left.length && j < right.length) {
      comparisons++;
      if (left[i].fc_GHz <= right[j].fc_GHz) {
        merged[k++] = left[i++];
      } else {
        merged[k++] = right[j++];
      }
    }

    while (i < left.length) {
      merged[k++] = left[i++];
    }

    while (j < right.length) {
      merged[k++] = right[j++];
    }

    return merged;
  }

  const sorted = sortSlice(modes);
  const sortTimeMs = performance.now() - startTime;

  return {
    sorted,
    comparisons,
    sortTimeMs,
  };
}

/**
 * Single O(N) linear pass over a sorted ModeRecord array to group consecutive modes
 * whose cutoff frequencies differ by at most epsilon (GHz). Emits groups with >= 2 modes.
 */
export function findDegenerateModes(
  sortedModes: readonly ModeRecord[],
  epsilon: number = DEGENERACY_EPSILON
): DegenerateGroup[] {
  const groups: DegenerateGroup[] = [];
  const total = sortedModes.length;
  let i = 0;

  while (i < total) {
    const anchorFc = sortedModes[i].fc_GHz;
    const groupModeIds: string[] = [sortedModes[i].id];
    let j = i + 1;

    while (j < total && Math.abs(sortedModes[j].fc_GHz - anchorFc) <= epsilon) {
      groupModeIds.push(sortedModes[j].id);
      j++;
    }

    if (groupModeIds.length >= 2) {
      groups.push({
        fc_GHz: anchorFc,
        modes: groupModeIds,
      });
    }

    i = j;
  }

  return groups;
}

/**
 * Explicit O(N) linear scan searching for a mode by normalized ID (e.g. "te 10" -> "TE10").
 */
export function searchByModeName(
  modes: readonly ModeRecord[],
  query: string
): ModeRecord | null {
  const normalized = query.trim().toUpperCase().replace(/\s+/g, "");
  if (normalized.length === 0) {
    return null;
  }

  for (let i = 0; i < modes.length; i++) {
    if (modes[i].id.toUpperCase() === normalized) {
      return modes[i];
    }
  }

  return null;
}

/**
 * Explicit O(N) linear scan collecting all modes whose ID starts with the normalized
 * prefix (e.g. "te" -> all TE modes, "te 10" -> ["TE10"]), preserving input order.
 */
export function searchModesByPrefix(
  modes: readonly ModeRecord[],
  query: string
): ModeRecord[] {
  const normalized = query.trim().toUpperCase().replace(/\s+/g, "");
  if (normalized.length === 0) {
    return modes.slice();
  }

  const matches: ModeRecord[] = [];
  for (let i = 0; i < modes.length; i++) {
    if (modes[i].id.toUpperCase().startsWith(normalized)) {
      matches.push(modes[i]);
    }
  }

  return matches;
}

/**
 * Binary Search (O(log N)) returning the first index in sortedModes with fc_GHz >= targetFc.
 */
export function lowerBoundFc(
  sortedModes: readonly ModeRecord[],
  targetFc: number
): number {
  let low = 0;
  let high = sortedModes.length;

  while (low < high) {
    const mid = low + ((high - low) >> 1);
    if (sortedModes[mid].fc_GHz < targetFc) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return low;
}

/**
 * Binary Search (O(log N)) returning the first index in sortedModes with fc_GHz > targetFc.
 */
export function upperBoundFc(
  sortedModes: readonly ModeRecord[],
  targetFc: number
): number {
  let low = 0;
  let high = sortedModes.length;

  while (low < high) {
    const mid = low + ((high - low) >> 1);
    if (sortedModes[mid].fc_GHz <= targetFc) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  return low;
}

/**
 * Finds all modes strictly below fTargetGHz (fc_GHz < fTargetGHz) using lowerBoundFc.
 * Complexity: O(log N + k).
 */
export function findModesBelowFrequency(
  sortedModes: readonly ModeRecord[],
  fTargetGHz: number
): ModeRecord[] {
  if (Number.isNaN(fTargetGHz)) {
    return [];
  }
  const upperIdx = lowerBoundFc(sortedModes, fTargetGHz);
  return sortedModes.slice(0, upperIdx);
}

/**
 * Finds all modes within the inclusive cutoff interval [fLowGHz, fHighGHz]
 * using lowerBoundFc and upperBoundFc. Complexity: O(log N + k).
 */
export function findModesInRange(
  sortedModes: readonly ModeRecord[],
  fLowGHz: number,
  fHighGHz: number
): ModeRecord[] {
  if (Number.isNaN(fLowGHz) || Number.isNaN(fHighGHz) || fLowGHz > fHighGHz) {
    return [];
  }

  const startIdx = lowerBoundFc(sortedModes, fLowGHz);
  const endIdx = upperBoundFc(sortedModes, fHighGHz);
  return sortedModes.slice(startIdx, endIdx);
}

import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/analyze/route";
import { filterModesPipeline } from "@/lib/waveguide/filtering";
import { buildModesCsv, sanitizeCsvCell } from "@/lib/waveguide/csv";
import {
  findDegenerateModes,
  findModesBelowFrequency,
  findModesInRange,
  lowerBoundFc,
  mergeSort,
  searchByModeName,
  searchModesByPrefix,
  upperBoundFc,
} from "@/lib/waveguide/algorithms";
import { analyzeWaveguide } from "@/lib/waveguide/analyzer";
import { C_LIGHT, ETA_0, WAVEGUIDE_PRESETS } from "@/lib/waveguide/constants";
import { calculateCutoffFrequencyGHz, generateModes } from "@/lib/waveguide/physics";
import type { AnalysisResult, ModeRecord } from "@/lib/waveguide/types";

describe("Physics & Benchmark Presets", () => {
  it("matches the WR-90 X-Band benchmark (a=22.86, b=10.16, f=10, m_max=2, n_max=2)", () => {
    const result = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    expect(result.totalModes).toBe(12);
    expect(result.teCount).toBe(8);
    expect(result.tmCount).toBe(4);
    expect(result.propagatingCount).toBe(1);

    const uniqueIds = new Set(result.modes.map((mode) => mode.id));
    expect(uniqueIds.size).toBe(12);

    expect(result.dominantMode).not.toBeNull();
    const dominant = result.dominantMode!;
    expect(dominant.id).toBe("TE10");
    expect(dominant.status).toBe("Propagating");
    expect(dominant.fc_GHz).toBeCloseTo(6.5571, 3);
    expect(dominant.beta).toBeCloseTo(158.24, 1);
    expect(dominant.vp).toBeCloseTo(3.9707e8, -5);
    expect(dominant.vg).toBeCloseTo(2.2635e8, -5);
    expect(dominant.impedance).toBeCloseTo(498.97, 1);
    expect(dominant.vp! * dominant.vg!).toBeCloseTo(C_LIGHT * C_LIGHT, -4);

    expect(result.firstFiveModes).toHaveLength(5);
    expect(result.firstFiveModes[0].id).toBe("TE10");
    expect(result.highestVpModes.map((m) => m.id)).toEqual(["TE10"]);
    expect(result.lowestVgModes.map((m) => m.id)).toEqual(["TE10"]);

    const groupStrings = result.degenerateGroups.map((g) => g.modes.join("/"));
    expect(groupStrings).toContain("TE11/TM11");
    expect(groupStrings).toContain("TE21/TM21");
  });

  it("passes WR-137 C-Band sanity checks", () => {
    const wr137 = WAVEGUIDE_PRESETS[1];
    expect(wr137.id).toBe("WR-137");

    const result = analyzeWaveguide({
      a_mm: wr137.a_mm,
      b_mm: wr137.b_mm,
      f_GHz: wr137.f_GHz,
      m_max: 2,
      n_max: 2,
    });

    expect(result.totalModes).toBe(12);
    expect(result.dominantMode?.id).toBe("TE10");
    // fc(TE10) = c / (2 * 0.03485) ≈ 4.3012 GHz < 6 GHz
    expect(result.dominantMode?.fc_GHz).toBeCloseTo(4.3012, 3);
    expect(result.dominantMode?.status).toBe("Propagating");
    expect(result.propagatingCount).toBe(1);
  });

  it("detects WR-62 (a = 2b) TE20/TE01 degeneracy and preserves tie-safe extremes", () => {
    const wr62 = WAVEGUIDE_PRESETS[2];
    expect(wr62.id).toBe("WR-62");

    const at15GHz = analyzeWaveguide({
      a_mm: wr62.a_mm,
      b_mm: wr62.b_mm,
      f_GHz: wr62.f_GHz,
      m_max: 2,
      n_max: 2,
    });

    const degenerateTe20Te01 = at15GHz.degenerateGroups.find(
      (g) => g.modes.includes("TE20") && g.modes.includes("TE01")
    );
    expect(degenerateTe20Te01).toBeDefined();
    expect(degenerateTe20Te01!.fc_GHz).toBeCloseTo(18.974, 2);

    // At 20 GHz (18.974 < 20 < 21.214), TE10, TE20, and TE01 propagate; TE20 & TE01 tie.
    const at20GHz = analyzeWaveguide({
      a_mm: wr62.a_mm,
      b_mm: wr62.b_mm,
      f_GHz: 20,
      m_max: 2,
      n_max: 2,
    });

    expect(at20GHz.highestVpModes.map((m) => m.id)).toEqual(["TE01", "TE20"]);
    expect(at20GHz.lowestVgModes.map((m) => m.id)).toEqual(["TE01", "TE20"]);

    // At 22 GHz (> 21.214 GHz), TE11 and TM11 also propagate and tie for highest vp / lowest vg.
    const at22GHz = analyzeWaveguide({
      a_mm: wr62.a_mm,
      b_mm: wr62.b_mm,
      f_GHz: 22,
      m_max: 2,
      n_max: 2,
    });

    expect(at22GHz.highestVpModes.map((m) => m.id)).toEqual(["TE11", "TM11"]);
    expect(at22GHz.lowestVgModes.map((m) => m.id)).toEqual(["TE11", "TM11"]);
  });

  it("enforces strict f === fc Evanescent boundary with null fields and no NaN/Infinity", () => {
    const a_mm = 22.86;
    const b_mm = 10.16;
    const exactFc = calculateCutoffFrequencyGHz(a_mm * 1e-3, b_mm * 1e-3, 1, 0);

    const result = analyzeWaveguide({
      a_mm,
      b_mm,
      f_GHz: exactFc,
      m_max: 2,
      n_max: 2,
    });

    const te10 = searchByModeName(result.modes, "TE10");
    expect(te10).not.toBeNull();
    expect(te10!.fc_GHz).toBe(exactFc);
    expect(te10!.status).toBe("Evanescent");
    expect(te10!.beta).toBeNull();
    expect(te10!.vp).toBeNull();
    expect(te10!.vg).toBeNull();
    expect(te10!.impedance).toBeNull();
    expect(result.propagatingCount).toBe(0);
    expect(result.highestVpModes).toEqual([]);
    expect(result.lowestVgModes).toEqual([]);

    for (const mode of result.modes) {
      expect(Number.isFinite(mode.fc_GHz)).toBe(true);
      expect(mode.beta).toBeNull();
      expect(mode.vp).toBeNull();
      expect(mode.vg).toBeNull();
      expect(mode.impedance).toBeNull();
    }
  });

  it("computes Z_TM = ETA_0 * sqrt(1 - (fc/f)^2) accurately for propagating TM modes", () => {
    const result = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 20,
      m_max: 2,
      n_max: 2,
    });

    const tm11 = searchByModeName(result.modes, "TM11");
    expect(tm11).not.toBeNull();
    expect(tm11!.status).toBe("Propagating");

    const r = Math.sqrt(1 - (tm11!.fc_GHz / 20) ** 2);
    expect(tm11!.impedance).toBeCloseTo(ETA_0 * r, 6);
  });
});

describe("Custom DSA Implementations", () => {
  it("preserves Merge Sort stability (TE before TM) and ascending order on shuffled inputs", () => {
    const generated = generateModes({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 25,
      m_max: 4,
      n_max: 4,
    });

    // Deterministic Fisher-Yates-like reversal/permutation while preserving TE/TM order
    // Actually test stability directly on TE/TM pairs by interleaving non-degenerate items
    // and keeping TE11 ahead of TM11 in input order.
    const shuffled: ModeRecord[] = [];
    for (let i = generated.length - 1; i >= 0; i--) {
      shuffled.push(generated[i]);
    }
    // Ensure TE11 appears before TM11 in input to verify stability on equal fc_GHz
    const te11Idx = shuffled.findIndex((m) => m.id === "TE11");
    const tm11Idx = shuffled.findIndex((m) => m.id === "TM11");
    if (te11Idx > tm11Idx) {
      const tmp = shuffled[te11Idx];
      shuffled[te11Idx] = shuffled[tm11Idx];
      shuffled[tm11Idx] = tmp;
    }

    const originalSnapshot = shuffled.map((m) => m.id);
    const { sorted, comparisons, sortTimeMs } = mergeSort(shuffled);

    // Input must remain unmutated
    expect(shuffled.map((m) => m.id)).toEqual(originalSnapshot);
    expect(comparisons).toBeGreaterThan(0);
    expect(sortTimeMs).toBeGreaterThanOrEqual(0);

    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].fc_GHz).toBeGreaterThanOrEqual(sorted[i - 1].fc_GHz);
    }

    const sortedTe11Idx = sorted.findIndex((m) => m.id === "TE11");
    const sortedTm11Idx = sorted.findIndex((m) => m.id === "TM11");
    expect(sortedTe11Idx).toBeLessThan(sortedTm11Idx);
  });

  it("groups degenerate modes in O(N) linear pass", () => {
    const generated = generateModes({
      a_mm: 15.80,
      b_mm: 7.90,
      f_GHz: 15,
      m_max: 2,
      n_max: 2,
    });
    const { sorted } = mergeSort(generated);
    const groups = findDegenerateModes(sorted);

    expect(groups.length).toBeGreaterThanOrEqual(3);
    for (const group of groups) {
      expect(group.modes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("supports normalized searchByModeName and Binary Search bounds/range queries", () => {
    const { modes } = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    const te10 = searchByModeName(modes, "  te 10 ");
    expect(te10).not.toBeNull();
    expect(te10!.id).toBe("TE10");

    expect(searchByModeName(modes, "tm 11")).not.toBeNull();
    expect(searchByModeName(modes, "TM10")).toBeNull();
    expect(searchByModeName(modes, "   ")).toBeNull();

    // Cutoff bounds on WR-90:
    // TE10 ≈ 6.557, TE20 ≈ 13.114, TE01 ≈ 14.753, TE11/TM11 ≈ 16.145
    expect(lowerBoundFc(modes, 0)).toBe(0);
    expect(upperBoundFc(modes, 100)).toBe(modes.length);

    const below15 = findModesBelowFrequency(modes, 15);
    expect(below15.map((m) => m.id)).toEqual(["TE10", "TE20", "TE01"]);

    const inRange = findModesInRange(modes, 13, 16.5);
    expect(inRange.map((m) => m.id)).toEqual(["TE20", "TE01", "TE11", "TM11"]);

    expect(findModesInRange(modes, 20, 10)).toEqual([]);
  });

  it("supports composable AND chained filtering (findModesBelowFrequency -> findModesInRange -> searchByModeName)", () => {
    const { modes } = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    // WR-90 sorted cutoffs: TE10 ≈ 6.557, TE20 ≈ 13.114, TE01 ≈ 14.753, TE11/TM11 ≈ 16.145
    // Step 1: fc < 16 GHz -> [TE10, TE20, TE01]
    const step1 = findModesBelowFrequency(modes, 16);
    expect(step1.map((m) => m.id)).toEqual(["TE10", "TE20", "TE01"]);

    // Step 2: [10, 20] GHz -> [TE20, TE01]
    const step2 = findModesInRange(step1, 10, 20);
    expect(step2.map((m) => m.id)).toEqual(["TE20", "TE01"]);

    // Step 3: searchByModeName -> TE20 matches, TE10 is excluded by Step 2
    expect(searchByModeName(step2, "TE20")?.id).toBe("TE20");
    expect(searchByModeName(step2, "TE10")).toBeNull();

    // Verify filterModesPipeline matches the same composable AND behavior
    const combined = filterModesPipeline(modes, {
      belowFreq: "16",
      rangeLow: "10",
      rangeHigh: "20",
      modeQuery: "te 20",
    });
    expect(combined.filtered.map((m) => m.id)).toEqual(["TE20"]);
    expect(combined.isRangeInvalid).toBe(false);

    const excludedByRange = filterModesPipeline(modes, {
      belowFreq: "16",
      rangeLow: "10",
      rangeHigh: "20",
      modeQuery: "TE10",
    });
    expect(excludedByRange.filtered).toEqual([]);

    // Partial bounds: low only (high = Infinity) and high only (low = 0)
    const lowOnly = filterModesPipeline(modes, {
      belowFreq: "16",
      rangeLow: "13",
      rangeHigh: "",
      modeQuery: "",
    });
    expect(lowOnly.filtered.map((m) => m.id)).toEqual(["TE20", "TE01"]);

    const highOnly = filterModesPipeline(modes, {
      belowFreq: "",
      rangeLow: "",
      rangeHigh: "14",
      modeQuery: "",
    });
    expect(highOnly.filtered.map((m) => m.id)).toEqual(["TE10", "TE20"]);

    // Invalid range (Min > Max) returns [] and flags isRangeInvalid
    const inverted = filterModesPipeline(modes, {
      belowFreq: "16",
      rangeLow: "15",
      rangeHigh: "10",
      modeQuery: "",
    });
    expect(inverted.filtered).toEqual([]);
    expect(inverted.isRangeInvalid).toBe(true);

    // Prefix modeQuery in filterModesPipeline combines with cutoff filters
    const prefixCombined = filterModesPipeline(modes, {
      belowFreq: "18",
      rangeLow: "10",
      rangeHigh: "20",
      modeQuery: "TE",
    });
    expect(prefixCombined.filtered.every((m) => m.id.startsWith("TE"))).toBe(true);
    expect(prefixCombined.filtered.map((m) => m.id)).toEqual(["TE20", "TE01", "TE11"]);
  });

  it("supports normalized prefix search with searchModesByPrefix and chained filtering", () => {
    const { modes } = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    // "te" returns all TE modes in ascending fc order
    const teModes = searchModesByPrefix(modes, "te");
    expect(teModes).toHaveLength(8);
    expect(teModes.every((m) => m.type === "TE")).toBe(true);
    for (let i = 1; i < teModes.length; i++) {
      expect(teModes[i].fc_GHz).toBeGreaterThanOrEqual(teModes[i - 1].fc_GHz);
    }

    // "TM1" returns only TM1n modes
    const tm1Modes = searchModesByPrefix(modes, "TM1");
    expect(tm1Modes.map((m) => m.id)).toEqual(["TM11", "TM12"]);

    // "  te 10 " returns [TE10]
    const exactSpaced = searchModesByPrefix(modes, "  te 10 ");
    expect(exactSpaced.map((m) => m.id)).toEqual(["TE10"]);

    // Empty / whitespace query returns all modes
    expect(searchModesByPrefix(modes, "   ")).toHaveLength(modes.length);

    // Chained: only TE modes strictly below 18 GHz (excludes TM11 at 16.145 GHz)
    const teBelow18 = searchModesByPrefix(findModesBelowFrequency(modes, 18), "TE");
    expect(teBelow18.map((m) => m.id)).toEqual(["TE10", "TE20", "TE01", "TE11"]);
  });
});

describe("POST /api/analyze Route Handler", () => {
  function makeJsonRequest(body: string, contentType = "application/json"): Request {
    return new Request("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body,
    });
  }

  it("returns 200 with AnalysisResult for a valid payload", async () => {
    const response = await POST(
      makeJsonRequest(
        JSON.stringify({
          a_mm: 22.86,
          b_mm: 10.16,
          f_GHz: 10,
          m_max: 2,
          n_max: 2,
        })
      )
    );

    expect(response.status).toBe(200);
    const data = (await response.json()) as AnalysisResult;
    expect(data.totalModes).toBe(12);
    expect(data.dominantMode?.id).toBe("TE10");
    expect(data.metrics.sortAlgorithm).toBe("Merge Sort");
  });

  it("returns 400 when m_max === 0 && n_max === 0", async () => {
    const response = await POST(
      makeJsonRequest(
        JSON.stringify({
          a_mm: 22.86,
          b_mm: 10.16,
          f_GHz: 10,
          m_max: 0,
          n_max: 0,
        })
      )
    );

    expect(response.status).toBe(400);
    const payload = (await response.json()) as { error: string };
    expect(payload.error).toContain("At least one mode index must be >= 1");
  });

  it("returns 400 when m_max exceeds 50", async () => {
    const response = await POST(
      makeJsonRequest(
        JSON.stringify({
          a_mm: 22.86,
          b_mm: 10.16,
          f_GHz: 10,
          m_max: 51,
          n_max: 2,
        })
      )
    );

    expect(response.status).toBe(400);
  });

  it("returns 400 on negative dimensions, NaN/null values, and malformed JSON", async () => {
    const negativeRes = await POST(
      makeJsonRequest(
        JSON.stringify({
          a_mm: -22.86,
          b_mm: 10.16,
          f_GHz: 10,
          m_max: 2,
          n_max: 2,
        })
      )
    );
    expect(negativeRes.status).toBe(400);

    const nanRes = await POST(
      makeJsonRequest(
        JSON.stringify({
          a_mm: Number.NaN,
          b_mm: 10.16,
          f_GHz: 10,
          m_max: 2,
          n_max: 2,
        })
      )
    );
    expect(nanRes.status).toBe(400);

    const malformedRes = await POST(makeJsonRequest("{ invalid json "));
    expect(malformedRes.status).toBe(400);
  });

  it("rejects unsupported Content-Type and oversized payloads", async () => {
    const xmlRes = await POST(makeJsonRequest("<xml/>", "application/xml"));
    expect(xmlRes.status).toBe(415);

    const oversized = JSON.stringify({ padding: "x".repeat(20_000) });
    const oversizedRes = await POST(makeJsonRequest(oversized));
    expect(oversizedRes.status).toBe(413);
  });

  it("handles missing Content-Type, spoofed Content-Type, 1e309 Infinity, and extreme tiny dimensions cleanly", async () => {
    const validBody = JSON.stringify({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    // Missing Content-Type with valid JSON should parse cleanly
    const noCtValid = await POST(
      new Request("http://localhost:3000/api/analyze", {
        method: "POST",
        body: validBody,
      })
    );
    expect(noCtValid.status).toBe(200);

    // Missing Content-Type with empty/malformed body should return 400 without leaking internals
    const noCtEmpty = await POST(
      new Request("http://localhost:3000/api/analyze", {
        method: "POST",
      })
    );
    expect(noCtEmpty.status).toBe(400);
    const noCtEmptyJson = (await noCtEmpty.json()) as { error: string; stack?: unknown };
    expect(noCtEmptyJson.error).toBe("Invalid JSON payload");
    expect(noCtEmptyJson.stack).toBeUndefined();

    // Spoofed Content-Type should be rejected with 415
    const spoofedCt = await POST(makeJsonRequest(validBody, "application/json-evil"));
    expect(spoofedCt.status).toBe(415);

    // Raw 1e309 parses to Infinity in JSON.parse and must be rejected with 400
    const rawInfinityRes = await POST(
      makeJsonRequest('{"a_mm":1e309,"b_mm":10.16,"f_GHz":10,"m_max":2,"n_max":2}')
    );
    expect(rawInfinityRes.status).toBe(400);

    // Sub-atomic dimension causing IEEE-754 fc_GHz overflow must return 400, never Infinity/null
    const tinyDimRes = await POST(
      makeJsonRequest(
        JSON.stringify({
          a_mm: 1e-308,
          b_mm: 10.16,
          f_GHz: 10,
          m_max: 2,
          n_max: 2,
        })
      )
    );
    expect(tinyDimRes.status).toBe(400);
  });
});

describe("Edge Cases & CSV Hardening Regressions", () => {
  it("handles 0 propagating modes (f < fc_dominant), a < b, m_max=0 n_max=3, and m_max=50 n_max=50", () => {
    // 0 propagating modes on WR-90 at f = 5 GHz (< 6.5571 GHz)
    const zeroProp = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 5,
      m_max: 2,
      n_max: 2,
    });
    expect(zeroProp.propagatingCount).toBe(0);
    expect(zeroProp.dominantMode?.status).toBe("Evanescent");
    expect(zeroProp.highestVpModes).toEqual([]);
    expect(zeroProp.lowestVgModes).toEqual([]);

    // a < b swaps dominant mode to TE01
    const swapped = analyzeWaveguide({
      a_mm: 10.16,
      b_mm: 22.86,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });
    expect(swapped.dominantMode?.id).toBe("TE01");
    expect(swapped.dominantMode?.fc_GHz).toBeCloseTo(6.5571, 3);

    // m_max = 0, n_max = 3 generates only 3 TE modes and 0 TM modes
    const noTm = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 20,
      m_max: 0,
      n_max: 3,
    });
    expect(noTm.totalModes).toBe(3);
    expect(noTm.teCount).toBe(3);
    expect(noTm.tmCount).toBe(0);
    expect(noTm.firstFiveModes).toHaveLength(3);
    expect(noTm.modes.map((m) => m.id)).toEqual(["TE01", "TE02", "TE03"]);

    // m_max = 50, n_max = 50 generates 5100 finite, sorted modes
    const largeSweep = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 50,
      n_max: 50,
    });
    expect(largeSweep.totalModes).toBe(5100);
    expect(largeSweep.teCount).toBe(2600);
    expect(largeSweep.tmCount).toBe(2500);
    expect(searchByModeName(largeSweep.modes, "TE1,10")).not.toBeNull();
    expect(searchByModeName(largeSweep.modes, "TE11,0")).not.toBeNull();
    expect(Number.isFinite(largeSweep.modes[largeSweep.modes.length - 1].fc_GHz)).toBe(true);
  });

  it("handles empty arrays, exact degenerate boundaries, and NaN in Binary Search helpers", () => {
    expect(lowerBoundFc([], 10)).toBe(0);
    expect(upperBoundFc([], 10)).toBe(0);
    expect(findModesBelowFrequency([], 10)).toEqual([]);
    expect(findModesInRange([], 5, 15)).toEqual([]);

    const { modes } = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    const te11 = searchByModeName(modes, "TE11")!;
    // Strictly below exact TE11/TM11 cutoff must exclude both TE11 and TM11
    const strictlyBelow = findModesBelowFrequency(modes, te11.fc_GHz);
    expect(strictlyBelow.map((m) => m.id)).toEqual(["TE10", "TE20", "TE01"]);

    // Exact [fc, fc] range must return both degenerate modes at that cutoff
    const exactBoundary = findModesInRange(modes, te11.fc_GHz, te11.fc_GHz);
    expect(exactBoundary.map((m) => m.id)).toEqual(["TE11", "TM11"]);

    // Inverted and NaN bounds must return []
    expect(findModesInRange(modes, 20, 10)).toEqual([]);
    expect(findModesInRange(modes, Number.NaN, 20)).toEqual([]);
    expect(findModesInRange(modes, 5, Number.NaN)).toEqual([]);
    expect(findModesBelowFrequency(modes, Number.NaN)).toEqual([]);
  });

  it("neutralizes CSV formula injection and escapes commas/quotes in ModesTable export", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe(`"'=CMD('calc')"`);
    expect(sanitizeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(sanitizeCsvCell("-2+3")).toBe(`"'-2+3"`);
    expect(sanitizeCsvCell("@SUM(A1:A2)")).toBe(`"'@SUM(A1:A2)"`);
    expect(sanitizeCsvCell("\t=1+1")).toBe(`"'\t=1+1"`);
    expect(sanitizeCsvCell(" =1+1")).toBe(`"' =1+1"`);
    expect(sanitizeCsvCell('a, "b"')).toBe(`"a, ""b"""`);
    expect(sanitizeCsvCell(null)).toBe(`""`);

    const { modes } = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 1,
      n_max: 1,
    });
    const rankMap = new Map<string, number>(modes.map((m, idx) => [m.id, idx + 1]));
    const csv = buildModesCsv(modes, rankMap);
    const lines = csv.split("\r\n");

    expect(lines[0]).toBe(
      '"Rank","Mode","Type","fc (GHz)","Status","beta (rad/m)","vp (m/s)","vg (m/s)","Z (Ohms)"'
    );
    expect(lines[1]).toContain('"1","TE10","TE"');
    expect(lines[lines.length - 1]).toContain('"—"');
  });
});

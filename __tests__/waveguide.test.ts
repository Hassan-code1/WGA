import { describe, expect, it } from "vitest";
import { DELETE, GET, POST } from "@/app/api/analyze/route";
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
import {
  createWaveguide3DContext,
  cstJetColor,
  evaluateModeFieldPoint,
  evaluateWaveguide3DPoint,
  sampleXYCrossSection,
  sampleXZTopView,
  sampleYZSideView,
} from "@/lib/waveguide/fields";
import type { AnalysisResult, ModeRecord } from "@/lib/waveguide/types";
import { computeSingleModeBandwidth } from "@/lib/waveguide/workflow";
import { GLOSSARY_ENTRIES, lookupRfTerm } from "@/lib/waveguide/glossary";
import {
  complex,
  computeRfNetworkSweep,
  evaluateRfNetworkPoint,
  resolveDefaultZ0,
} from "@/lib/waveguide/rfNetwork";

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

  it("rejects unsupported Content-Type and oversized payloads (> 4096 bytes)", async () => {
    const xmlRes = await POST(makeJsonRequest("<xml/>", "application/xml"));
    expect(xmlRes.status).toBe(415);

    const textRes = await POST(
      makeJsonRequest(
        JSON.stringify({ a_mm: 22.86, b_mm: 10.16, f_GHz: 10, m_max: 2, n_max: 2 }),
        "text/plain"
      )
    );
    expect(textRes.status).toBe(415);

    // Payload of 4097 bytes (just over the 4096-byte cap) must return 413
    const base = '{"padding":"';
    const suffix = '"}';
    const fillLen = 4097 - base.length - suffix.length;
    const justOverLimit = `${base}${"x".repeat(fillLen)}${suffix}`;
    expect(Buffer.byteLength(justOverLimit, "utf8")).toBe(4097);

    const justOverRes = await POST(makeJsonRequest(justOverLimit));
    expect(justOverRes.status).toBe(413);
    const justOverJson = (await justOverRes.json()) as { error: string; stack?: unknown };
    expect(justOverJson.error).toBe("Request body exceeds maximum allowed size");
    expect(justOverJson.stack).toBeUndefined();

    const oversized = JSON.stringify({ padding: "x".repeat(20_000) });
    const oversizedRes = await POST(makeJsonRequest(oversized));
    expect(oversizedRes.status).toBe(413);
  });

  it("handles missing Content-Type, spoofed Content-Type, 1e309 Infinity, non-object JSON, and extreme tiny dimensions cleanly", async () => {
    const validBody = JSON.stringify({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    // Missing explicit Content-Type (defaults to text/plain or null) must be rejected with 415
    const noCtWithBody = await POST(
      new Request("http://localhost:3000/api/analyze", {
        method: "POST",
        body: validBody,
      })
    );
    expect(noCtWithBody.status).toBe(415);

    const noCtEmpty = await POST(
      new Request("http://localhost:3000/api/analyze", {
        method: "POST",
      })
    );
    expect(noCtEmpty.status).toBe(415);

    // application/json with charset parameter must be accepted
    const jsonWithCharset = await POST(
      makeJsonRequest(validBody, "application/json; charset=utf-8")
    );
    expect(jsonWithCharset.status).toBe(200);

    // Empty body with application/json Content-Type must return 400 without leaking internals
    const emptyJsonBody = await POST(makeJsonRequest(""));
    expect(emptyJsonBody.status).toBe(400);
    const emptyJsonPayload = (await emptyJsonBody.json()) as {
      error: string;
      stack?: unknown;
    };
    expect(emptyJsonPayload.error).toBe("Invalid JSON payload");
    expect(emptyJsonPayload.stack).toBeUndefined();

    // Non-object JSON payloads (null, array) must return 400 cleanly
    const arrayRes = await POST(makeJsonRequest("[1,2,3]"));
    expect(arrayRes.status).toBe(400);
    const nullRes = await POST(makeJsonRequest("null"));
    expect(nullRes.status).toBe(400);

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

  it("enforces per-IP sliding-window rate limit (429 with Retry-After) and rejects non-POST methods (405)", async () => {
    const getRes = await GET();
    expect(getRes.status).toBe(405);
    expect(getRes.headers.get("Allow")).toBe("POST");
    const getJson = (await getRes.json()) as { error: string };
    expect(getJson.error).toBe("Method not allowed");

    const deleteRes = await DELETE();
    expect(deleteRes.status).toBe(405);
    expect(deleteRes.headers.get("Allow")).toBe("POST");

    const validBody = JSON.stringify({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 1,
      n_max: 1,
    });
    const testIp = "198.51.100.77";

    for (let i = 0; i < 60; i++) {
      const res = await POST(
        new Request("http://localhost:3000/api/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": `${testIp}, 10.0.0.1`,
          },
          body: validBody,
        })
      );
      expect(res.status).toBe(200);
    }

    const limitedRes = await POST(
      new Request("http://localhost:3000/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": testIp,
        },
        body: validBody,
      })
    );
    expect(limitedRes.status).toBe(429);
    const retryAfter = Number(limitedRes.headers.get("Retry-After"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    const limitedJson = (await limitedRes.json()) as { error: string; stack?: unknown };
    expect(limitedJson.error).toContain("Too many requests");
    expect(limitedJson.stack).toBeUndefined();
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

  it("computes single-mode bandwidth [fc1, fc2] and operating regime accurately", () => {
    const wr90Single = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });
    const bwSingle = computeSingleModeBandwidth(wr90Single.modes, 10);
    expect(bwSingle.fc1).toBeCloseTo(6.5571, 3);
    expect(bwSingle.fc2).toBeCloseTo(13.1141, 3);
    expect(bwSingle.bandwidthGHz).toBeCloseTo(6.5571, 3);
    expect(bwSingle.regime).toBe("single-mode");

    const bwBelow = computeSingleModeBandwidth(wr90Single.modes, 5);
    expect(bwBelow.regime).toBe("below-cutoff");

    const bwOvermoded = computeSingleModeBandwidth(wr90Single.modes, 15);
    expect(bwOvermoded.regime).toBe("overmoded");

    const squareGuide = analyzeWaveguide({
      a_mm: 20,
      b_mm: 20,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });
    const bwSquare = computeSingleModeBandwidth(squareGuide.modes, 10);
    expect(bwSquare.bandwidthGHz).toBe(0);
    expect(bwSquare.regime).toBe("degenerate-dominant");
  });
});

describe("Analytical Waveguide Field Engine", () => {
  it("satisfies metallic wall boundary conditions (tangential E = 0 within 1e-9) for TE10 and TM11", () => {
    const a_m = 0.02286;
    const b_m = 0.01016;
    const sampleFractions = [0, 0.25, 0.5, 0.75, 1];
    const phi_rad = Math.PI / 2;

    for (const mode of [
      { type: "TE" as const, m: 1, n: 0 },
      { type: "TM" as const, m: 1, n: 1 },
    ]) {
      // Ex must vanish on bottom (y = 0) and top (y = b) walls
      for (const fx of sampleFractions) {
        const x_m = fx * a_m;
        const bottom = evaluateModeFieldPoint({
          ...mode,
          a_m,
          b_m,
          x_m,
          y_m: 0,
          phi_rad,
        });
        const top = evaluateModeFieldPoint({
          ...mode,
          a_m,
          b_m,
          x_m,
          y_m: b_m,
          phi_rad,
        });
        expect(Math.abs(bottom.Ex)).toBeLessThan(1e-9);
        expect(Math.abs(top.Ex)).toBeLessThan(1e-9);
      }

      // Ey must vanish on left (x = 0) and right (x = a) walls
      for (const fy of sampleFractions) {
        const y_m = fy * b_m;
        const left = evaluateModeFieldPoint({
          ...mode,
          a_m,
          b_m,
          x_m: 0,
          y_m,
          phi_rad,
        });
        const right = evaluateModeFieldPoint({
          ...mode,
          a_m,
          b_m,
          x_m: a_m,
          y_m,
          phi_rad,
        });
        expect(Math.abs(left.Ey)).toBeLessThan(1e-9);
        expect(Math.abs(right.Ey)).toBeLessThan(1e-9);
      }
    }

    // TE10 has Ez === 0 everywhere; TM11 has Hz === 0 everywhere
    const teCenter = evaluateModeFieldPoint({
      type: "TE",
      m: 1,
      n: 0,
      a_m,
      b_m,
      x_m: a_m / 2,
      y_m: b_m / 2,
      phi_rad: 0.4,
    });
    expect(teCenter.Ez).toBe(0);
    expect(Math.abs(teCenter.Ey)).toBeGreaterThan(0);

    const tmCenter = evaluateModeFieldPoint({
      type: "TM",
      m: 1,
      n: 1,
      a_m,
      b_m,
      x_m: a_m / 2,
      y_m: b_m / 2,
      phi_rad: 0.4,
    });
    expect(tmCenter.Hz).toBe(0);
    expect(Math.abs(tmCenter.Ez)).toBeGreaterThan(0);
  });

  it("generates XY, XZ, and YZ field grids for propagating and evanescent modes", () => {
    const analysis = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });

    const te10 = analysis.modes.find((m) => m.id === "TE10")!;
    const tm11 = analysis.modes.find((m) => m.id === "TM11")!;

    const xyProp = sampleXYCrossSection(te10, 22.86, 10.16, 10);
    expect(xyProp.isEvanescent).toBe(false);
    expect(xyProp.lambdaG_m).toBeGreaterThan(0);
    expect(xyProp.samples).toHaveLength(xyProp.cols * xyProp.rows);
    expect(xyProp.samples.some((s) => s.eVec.mag > 0.5)).toBe(true);

    const xzProp = sampleXZTopView(te10, 22.86, 10.16, 10);
    expect(xzProp.plane).toBe("xz");
    expect(xzProp.samples.some((s) => Math.abs(s.hVec.u) > 0.1)).toBe(true);

    const yzProp = sampleYZSideView(te10, 22.86, 10.16, 10);
    expect(yzProp.plane).toBe("yz");
    expect(yzProp.samples.some((s) => Math.abs(s.eVec.v) > 0.1)).toBe(true);

    const xyEvan = sampleXYCrossSection(tm11, 22.86, 10.16, 10);
    expect(xyEvan.isEvanescent).toBe(true);
    expect(xyEvan.lambdaG_m).toBeNull();
    expect(xyEvan.alpha_Npm).toBeGreaterThan(0);
    expect(xyEvan.samples.some((s) => s.eVec.mag > 0.5)).toBe(true);
  });

  it("maps CST Rainbow (Jet) colormap stops and supports phaseRad traveling-wave shifts", () => {
    expect(cstJetColor(-0.5)).toBe("#0000CC");
    expect(cstJetColor(0)).toBe("#0000CC");
    expect(cstJetColor(0.25)).toBe("#00CCFF");
    expect(cstJetColor(0.5)).toBe("#00E64D");
    expect(cstJetColor(0.75)).toBe("#FFE600");
    expect(cstJetColor(1)).toBe("#FF1A1A");
    expect(cstJetColor(1.5)).toBe("#FF1A1A");
    expect(cstJetColor(Number.NaN)).toBe("#0000CC");

    // Verify phaseRad shifts cos(beta*z - phaseRad) / sin(beta*z - phaseRad)
    const analysis = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });
    const te10 = analysis.modes.find((m) => m.id === "TE10")!;
    const ctx3d = createWaveguide3DContext(te10, 22.86, 10.16, 10);
    expect(ctx3d.isEvanescent).toBe(false);
    expect(ctx3d.lambdaG_m).not.toBeNull();
    expect(ctx3d.length_m).toBeCloseTo(2 * ctx3d.lambdaG_m!, 6);

    // At z = 0, center x = a/2, y = b/2: phaseRad = 0 -> sin(0) = 0 -> eNorm = 0; phaseRad = pi/2 -> eNorm = 1
    const atPhaseZero = evaluateWaveguide3DPoint(ctx3d, ctx3d.a_m / 2, ctx3d.b_m / 2, 0, 0);
    const atPhaseQuarter = evaluateWaveguide3DPoint(
      ctx3d,
      ctx3d.a_m / 2,
      ctx3d.b_m / 2,
      0,
      Math.PI / 2
    );
    expect(atPhaseZero.eNorm).toBeCloseTo(0, 6);
    expect(atPhaseQuarter.eNorm).toBeCloseTo(1, 3);
  });
});

describe("Analytical RF Network Engine", () => {
  it("satisfies lossless passivity (|S11|^2 + |S21|^2 ≈ 1) across TE and TM sweeps", () => {
    const analysis = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 20,
      m_max: 2,
      n_max: 2,
    });
    const te10 = analysis.modes.find((m) => m.id === "TE10")!;
    const tm11 = analysis.modes.find((m) => m.id === "TM11")!;

    for (const mode of [te10, tm11]) {
      const z0 = resolveDefaultZ0(mode);
      const sweep = computeRfNetworkSweep({
        mode,
        a_mm: 22.86,
        b_mm: 10.16,
        operatingFreqGHz: 20,
        length_mm: 50,
        z0_ohm: z0,
        zL: complex(z0, 0),
      });

      expect(sweep.points).toHaveLength(120);
      expect(sweep.points.some((p) => p.isOperatingFreq && p.f_GHz === 20)).toBe(true);

      for (const pt of sweep.points) {
        const powerSum = pt.s11Mag * pt.s11Mag + pt.s21Mag * pt.s21Mag;
        expect(powerSum).toBeCloseTo(1, 6);
        expect(Number.isFinite(pt.s11Db)).toBe(true);
        expect(Number.isFinite(pt.s21Db)).toBe(true);
        expect(Number.isFinite(pt.vswr)).toBe(true);
      }

      // Check with mismatched port impedance Z0 = 50 Ohms as well
      const unmatchedSweep = computeRfNetworkSweep({
        mode,
        a_mm: 22.86,
        b_mm: 10.16,
        operatingFreqGHz: 20,
        length_mm: 50,
        z0_ohm: 50,
        zL: complex(100, 40),
      });
      for (const pt of unmatchedSweep.points) {
        if (pt.isPropagating) {
          const powerSum = pt.s11Mag * pt.s11Mag + pt.s21Mag * pt.s21Mag;
          expect(powerSum).toBeCloseTo(1, 6);
        }
      }
    }
  });

  it("yields |Gamma_in| ≈ 0 and VSWR ≈ 1 when matched (Z_L = Z0 = Zw above cutoff)", () => {
    const analysis = analyzeWaveguide({
      a_mm: 22.86,
      b_mm: 10.16,
      f_GHz: 10,
      m_max: 2,
      n_max: 2,
    });
    const te10 = analysis.dominantMode!;
    const z0 = resolveDefaultZ0(te10);

    const sweep = computeRfNetworkSweep({
      mode: te10,
      a_mm: 22.86,
      b_mm: 10.16,
      operatingFreqGHz: 10,
      length_mm: 50,
      z0_ohm: z0,
      zL: complex(z0, 0),
    });

    expect(sweep.operatingPoint.isPropagating).toBe(true);
    expect(sweep.operatingPoint.gammaMag).toBeCloseTo(0, 9);
    expect(sweep.operatingPoint.vswr).toBeCloseTo(1, 9);
    expect(sweep.operatingPoint.s11Mag).toBeCloseTo(0, 9);
    expect(sweep.operatingPoint.s21Mag).toBeCloseTo(1, 9);

    // 2:1 resistive mismatch Z_L = 2 * Z0 yields VSWR = 2.0 above cutoff when Zw = Z0
    const mismatchSweep = computeRfNetworkSweep({
      mode: te10,
      a_mm: 22.86,
      b_mm: 10.16,
      operatingFreqGHz: 10,
      length_mm: 50,
      z0_ohm: z0,
      zL: complex(2 * z0, 0),
    });
    expect(mismatchSweep.operatingPoint.gammaMag).toBeCloseTo(1 / 3, 6);
    expect(mismatchSweep.operatingPoint.vswr).toBeCloseTo(2, 6);
  });

  it("exhibits exponential |S21| decay below cutoff, VSWR >= 1, and finite cutoff boundary", () => {
    const fc_GHz = calculateCutoffFrequencyGHz(0.02286, 0.01016, 1, 0);
    const fBelow = 0.7 * fc_GHz;

    const ptShort = evaluateRfNetworkPoint({
      modeType: "TE",
      fc_GHz,
      f_GHz: fBelow,
      length_m: 0.02,
      z0_ohm: 500,
      zL: complex(500, 0),
    });
    const ptMedium = evaluateRfNetworkPoint({
      modeType: "TE",
      fc_GHz,
      f_GHz: fBelow,
      length_m: 0.05,
      z0_ohm: 500,
      zL: complex(500, 0),
    });
    const ptLong = evaluateRfNetworkPoint({
      modeType: "TE",
      fc_GHz,
      f_GHz: fBelow,
      length_m: 0.1,
      z0_ohm: 500,
      zL: complex(500, 0),
    });

    expect(ptShort.isPropagating).toBe(false);
    expect(ptShort.s21Mag).toBeGreaterThan(ptMedium.s21Mag);
    expect(ptMedium.s21Mag).toBeGreaterThan(ptLong.s21Mag);
    expect(ptShort.vswr).toBeGreaterThanOrEqual(1);
    expect(ptMedium.vswr).toBeGreaterThanOrEqual(1);
    expect(ptLong.vswr).toBeGreaterThanOrEqual(1);

    // Exact cutoff f === fc and extreme evanescent length must remain finite
    const atCutoffTE = evaluateRfNetworkPoint({
      modeType: "TE",
      fc_GHz,
      f_GHz: fc_GHz,
      length_m: 0.05,
      z0_ohm: 376.73,
      zL: complex(376.73, 0),
    });
    const atCutoffTM = evaluateRfNetworkPoint({
      modeType: "TM",
      fc_GHz,
      f_GHz: fc_GHz,
      length_m: 0.05,
      z0_ohm: 376.73,
      zL: complex(376.73, 0),
    });
    const extremeLong = evaluateRfNetworkPoint({
      modeType: "TE",
      fc_GHz,
      f_GHz: 0.5 * fc_GHz,
      length_m: 5.0,
      z0_ohm: 376.73,
      zL: complex(376.73, 0),
    });

    for (const pt of [atCutoffTE, atCutoffTM, extremeLong]) {
      expect(Number.isFinite(pt.s11Mag)).toBe(true);
      expect(Number.isFinite(pt.s21Mag)).toBe(true);
      expect(Number.isFinite(pt.s11Db)).toBe(true);
      expect(Number.isFinite(pt.s21Db)).toBe(true);
      expect(Number.isFinite(pt.vswr)).toBe(true);
      expect(pt.vswr).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("RF Glossary Lookup", () => {
  it("resolves all canonical waveguide/RF terms and common aliases", () => {
    const requiredKeys = [
      "a",
      "b",
      "f",
      "m",
      "n",
      "εr",
      "μr",
      "L",
      "TE",
      "TM",
      "fc",
      "Dominant Mode",
      "Propagating",
      "Evanescent",
      "Degenerate",
      "Single-Mode Band",
      "Overmoded",
      "β",
      "α",
      "vp",
      "vg",
      "λg",
      "Z_TE",
      "Z_TM",
      "Z",
      "S11",
      "S21",
      "Γ",
      "VSWR",
      "Z0",
      "ZL",
    ];

    for (const key of requiredKeys) {
      const entry = lookupRfTerm(key);
      expect(entry).not.toBeNull();
      expect(entry!.fullName.length).toBeGreaterThan(0);
      expect(entry!.description.length).toBeGreaterThan(10);
    }

    expect(lookupRfTerm("beta")?.term).toBe("β");
    expect(lookupRfTerm("alpha")?.term).toBe("α");
    expect(lookupRfTerm("lambda_g")?.term).toBe("λg");
    expect(lookupRfTerm("gamma")?.term).toBe("Γ");
    expect(lookupRfTerm("vswr")?.term).toBe("VSWR");
    expect(lookupRfTerm("nonexistent_rf_term")).toBeNull();
    expect(GLOSSARY_ENTRIES.length).toBeGreaterThanOrEqual(30);
  });
});

import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeWaveguide } from "@/lib/waveguide/analyzer";

export const runtime = "nodejs";

const MAX_REQUEST_BYTES = 4096;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const MAX_TRACKED_IPS = 10_000;

const rateLimitStore = new Map<string, number[]>();

const analyzeRequestSchema = z
  .object({
    a_mm: z
      .number({ error: "Broad wall a_mm must be a finite number" })
      .finite("Broad wall a_mm must be finite")
      .gt(0, "Broad wall a_mm must be greater than 0")
      .lte(10000, "Broad wall a_mm must be <= 10000"),
    b_mm: z
      .number({ error: "Narrow wall b_mm must be a finite number" })
      .finite("Narrow wall b_mm must be finite")
      .gt(0, "Narrow wall b_mm must be greater than 0")
      .lte(10000, "Narrow wall b_mm must be <= 10000"),
    f_GHz: z
      .number({ error: "Operating frequency f_GHz must be a finite number" })
      .finite("Operating frequency f_GHz must be finite")
      .gt(0, "Operating frequency f_GHz must be greater than 0")
      .lte(10000, "Operating frequency f_GHz must be <= 10000"),
    m_max: z
      .number({ error: "m_max must be an integer" })
      .int("m_max must be an integer")
      .min(0, "m_max must be >= 0")
      .max(50, "m_max must be <= 50"),
    n_max: z
      .number({ error: "n_max must be an integer" })
      .int("n_max must be an integer")
      .min(0, "n_max must be >= 0")
      .max(50, "n_max must be <= 50"),
  })
  .refine((data) => !(data.m_max === 0 && data.n_max === 0), {
    message: "At least one mode index must be >= 1",
    path: ["m_max"],
  });

function extractClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

function checkRateLimit(
  clientIp: string
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  const existing = rateLimitStore.get(clientIp);
  const active = existing ? existing.filter((ts) => ts > windowStart) : [];

  if (active.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitStore.set(clientIp, active);
    const oldestTs = active[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestTs + RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }

  active.push(now);
  rateLimitStore.set(clientIp, active);

  // Evict stale IP buckets to cap memory usage under spoofed X-Forwarded-For floods.
  if (rateLimitStore.size > MAX_TRACKED_IPS) {
    for (const [ip, timestamps] of rateLimitStore) {
      const latest = timestamps[timestamps.length - 1] ?? 0;
      if (latest <= windowStart) {
        rateLimitStore.delete(ip);
      }
      if (rateLimitStore.size <= MAX_TRACKED_IPS) {
        break;
      }
    }
    if (rateLimitStore.size > MAX_TRACKED_IPS) {
      const oldestKey = rateLimitStore.keys().next().value;
      if (oldestKey !== undefined) {
        rateLimitStore.delete(oldestKey);
      }
    }
  }

  return { allowed: true };
}

async function readBodyWithByteLimit(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false }> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return { ok: false };
    }
  }

  if (!request.body) {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > maxBytes) {
      return { ok: false };
    }
    return { ok: true, text: raw };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          return { ok: false };
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { ok: true, text: new TextDecoder().decode(combined) };
}

/** Rejects non-POST methods with a clean JSON 405 response. */
function methodNotAllowed(): NextResponse {
  return NextResponse.json(
    { error: "Method not allowed" },
    {
      status: 405,
      headers: { Allow: "POST" },
    }
  );
}

export const GET = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const HEAD = methodNotAllowed;
export const OPTIONS = methodNotAllowed;

/** Handles POST /api/analyze requests with rate limiting, strict validation, and DoS guards. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const rateLimit = checkRateLimit(extractClientIp(request));
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSec) },
        }
      );
    }

    const contentType = request.headers.get("content-type");
    const mediaType = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
    if (mediaType !== "application/json") {
      return NextResponse.json(
        { error: "Unsupported Content-Type; expected application/json" },
        { status: 415 }
      );
    }

    const bodyResult = await readBodyWithByteLimit(request, MAX_REQUEST_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: "Request body exceeds maximum allowed size" },
        { status: 413 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(bodyResult.text);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    if (
      parsedJson === null ||
      typeof parsedJson !== "object" ||
      Array.isArray(parsedJson)
    ) {
      return NextResponse.json(
        { error: "Request body must be a JSON object" },
        { status: 400 }
      );
    }

    const validation = analyzeRequestSchema.safeParse(parsedJson);
    if (!validation.success) {
      const details = validation.error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        message: issue.message,
      }));
      return NextResponse.json(
        {
          error: details[0]?.message ?? "Invalid input parameters",
          details,
        },
        { status: 400 }
      );
    }

    const result = analyzeWaveguide(validation.data);
    for (let i = 0; i < result.modes.length; i++) {
      if (!Number.isFinite(result.modes[i].fc_GHz)) {
        return NextResponse.json(
          { error: "Dimensions produce non-finite cutoff frequencies" },
          { status: 400 }
        );
      }
    }

    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

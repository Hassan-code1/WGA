import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeWaveguide } from "@/lib/waveguide/analyzer";

export const runtime = "nodejs";

const MAX_REQUEST_BYTES = 16_384;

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

/** Handles POST /api/analyze requests with strict validation and DoS guards. */
export async function POST(request: Request): Promise<NextResponse> {
  try {
    const contentType = request.headers.get("content-type");
    if (contentType !== null && contentType.trim() !== "") {
      const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
      const isAllowedContentType =
        mediaType === "application/json" ||
        mediaType.endsWith("+json") ||
        mediaType === "text/plain";

      if (!isAllowedContentType) {
        return NextResponse.json(
          { error: "Unsupported Content-Type; expected application/json" },
          { status: 415 }
        );
      }
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader !== null) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
        return NextResponse.json(
          { error: "Request body exceeds maximum allowed size" },
          { status: 413 }
        );
      }
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Request body exceeds maximum allowed size" },
        { status: 413 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400 }
      );
    }

    const validation = analyzeRequestSchema.safeParse(parsedJson);
    if (!validation.success) {
      const details = validation.error.issues.map((issue) => ({
        path: issue.path.join("."),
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

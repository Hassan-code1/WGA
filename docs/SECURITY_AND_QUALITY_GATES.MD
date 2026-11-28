# Security, Validation & Code Quality Gates

## Input Validation & DoS Protection (`POST /api/analyze`)
- Validate request body with `zod` on the server:
  - `a_mm`, `b_mm`, `f_GHz`: finite numbers, `> 0` and `<= 10000`.
  - `m_max`, `n_max`: integers, `>= 0` and `<= 50` (caps total modes at ~5,200 to prevent CPU/browser freeze).
  - Explicit `.refine()`: reject `m_max === 0 && n_max === 0` with `400 Bad Request` ("At least one mode index must be >= 1").
- Gracefully catch malformed JSON payloads (`400 Bad Request`) and unexpected errors (`500 Internal Server Error`) without leaking stack traces.
- Reject non-JSON or oversized request bodies cleanly.

## Numerical & Data Safety
- Never emit `NaN`, `Infinity`, or `-Infinity` in any API response or UI cell.
- Neutralize CSV formula injection in `ModesTable.tsx` export (prefix any cell starting with `=`, `+`, `-`, or `@` if ever string-derived, and properly quote fields).
- No `dangerouslySetInnerHTML`, no `eval`, no raw HTML injection.

## Code Quality Standards
- TypeScript `strict: true` with zero `any` types and zero `@ts-ignore` / `@ts-expect-error`.
- All physics/DSA modules in `lib/waveguide/` must be pure, deterministic, and side-effect free.
- Passing gates required before completion: `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, and `npm run build`.
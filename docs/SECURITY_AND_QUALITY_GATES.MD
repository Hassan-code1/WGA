# Security, Validation & Quality Gates — wvmodule

## HTTP Security Headers & Runtime Hardening (`next.config.ts`)
`next.config.ts` disables the `X-Powered-By` header (`poweredByHeader: false`), enables HTTP compression (`compress: true`), and applies security headers across all routes (`/(.*)`):
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `Content-Security-Policy`: restricts `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `frame-ancestors 'none'` (allowing `'unsafe-eval'` / `ws:` / `wss:` only in `development` mode).

## Input Validation, Rate Limiting & DoS Protection (`POST /api/analyze`)
Implemented in `app/api/analyze/route.ts` (`export const runtime = "nodejs";`):
- **Sliding-Window Per-IP Rate Limit:** Caps requests at `RATE_LIMIT_MAX_REQUESTS = 60` per `RATE_LIMIT_WINDOW_MS = 60_000` ms (`1 minute`), returning `429 Too Many Requests` with `Retry-After`. Evicts stale IP buckets and caps `rateLimitStore` at `MAX_TRACKED_IPS = 10_000` to prevent memory exhaustion under spoofed `x-forwarded-for` floods.
- **Method Allowlist:** Non-`POST` methods (`GET`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`) return `405 Method Not Allowed` with `Allow: POST`.
- **Strict Media Type & Streaming Size Limit:**
  - Accepts only `application/json` (with optional parameters such as `; charset=utf-8`), returning `415 Unsupported Media Type` otherwise.
  - Rejects payloads exceeding `MAX_REQUEST_BYTES = 4096` bytes (4 KB) via both `Content-Length` pre-checks and streaming byte-counting (`readBodyWithByteLimit`) with `413 Payload Too Large`.
- **Zod Schema & Object Guards:**
  - Rejects malformed JSON, `null`, or arrays (`400 Bad Request`).
  - Validates `a_mm`, `b_mm`, `f_GHz` as finite numbers `> 0` and `<= 10000`.
  - Validates `m_max`, `n_max` as integers in `[0, 50]` (capping total generated modes at `5,100`), and rejects `m_max === 0 && n_max === 0` (`"At least one mode index must be >= 1"`).
  - Verifies generated `fc_GHz` values are finite (`400 Bad Request` if sub-atomic inputs overflow) and returns `500 Internal Server Error` on unexpected exceptions without leaking stack traces.

## Numerical & Data Safety
- Never emit `NaN`, `Infinity`, or `-Infinity` in any API response, RF sweep point, or UI cell.
- Neutralize CSV formula injection in `lib/waveguide/csv.ts` (`sanitizeCsvCell`, used by `ModesTable.tsx`) by prefixing cells matching `/^[=+\-@\t\r\n]|^\s+[=+\-@]/` with `'` and RFC-4180 quoting all fields.
- Zero `dangerouslySetInnerHTML`, zero `eval`, zero raw HTML injection, and zero secret API keys or database credentials required.

## RF Network Lab & Field Canvas Numerical Safeguards
- **S-Parameter dB Clamping (`S_PARAM_DB_FLOOR = -60` in `lib/waveguide/rfNetwork.ts`):** `magnitudeToDb` floors linear magnitude at `1e-6` before computing `20 * Math.log10(safeMag)` and clamps output to `[-60, 0]` dB, preventing `-Infinity` when $|S_{11}| = 0$ (matched) or $|S_{21}| \to 0$ (deep evanescent). Linear magnitudes `s11Mag`, `s21Mag`, and `gammaMag` are capped at `1`.
- **VSWR Clamping (`VSWR_MAX_CLAMP = 20`):** When $1 - |\Gamma_{\text{in}}| \le 10^{-12}$ (as $|\Gamma_{\text{in}}| \to 1$), `evaluateRfNetworkPoint` clamps VSWR to `20` (and minimum `1`) and displays `≥ 20.0 : 1` in `RfNetworkLab.tsx` and `SmithChart.tsx`.
- **Cutoff Division-by-Zero Protection ($f = f_c$):** When `factor <= 1e-9`, `beta <= 1e-12`, or `alpha <= 1e-9` at exact cutoff $f = f_c$, `evaluateRfNetworkPoint` bypasses $1/\text{factor}$ and $1/\alpha$ divisions by evaluating the exact analytical series/shunt cutoff limit ($B = j\omega\mu_0 L$ for TE, $C = j\omega\epsilon_0 L$ for TM).
- **Pole-Free Input Impedance & Hyperbolic Overflow Guards:**
  - Above cutoff, $Z_{\text{in}}$ is evaluated with the `cos(theta)` / `sin(theta)` ratio rather than `tan(beta * L)` to avoid $\theta = \pi/2$ poles; `zIn` becomes `null` when `|den| <= 1e-12`, while $\Gamma_{\text{in}}$ is computed directly from the un-divided numerator/denominator polynomials so open-circuit limits stay finite.
  - Below cutoff, `cTanh` short-circuits $|\text{Re}(z)| > 20$ to $\pm 1$, and `evaluateRfNetworkPoint` switches to the closed-form asymptotic limit ($S_{21} = 0$, $Z_{\text{in}} = Z_w$) when $\alpha L > 300$ to avoid `Math.cosh`/`Math.sinh` overflow.
- **HiDPI Canvas Scaling Safety (`components/FieldPatternViewer.tsx`):** `window.devicePixelRatio` is bounded via `Math.min(window.devicePixelRatio || 1, 3)` and box dimensions are clamped to prevent excessive GPU/canvas memory allocation on zoomed or ultra-high-DPR screens.

## Release Quality Gates
- TypeScript `strict: true` with zero `any` types and zero `@ts-ignore` / `@ts-expect-error`.
- All physics, DSA, field, and RF network modules in `lib/waveguide/` are pure, deterministic, and side-effect free.
- Passing gates required before release: `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, and `npm run build`.

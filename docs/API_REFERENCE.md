# API Reference — `POST /api/analyze`

The backend exposes a single stateless analysis endpoint implemented in [`app/api/analyze/route.ts`](../app/api/analyze/route.ts) using the Next.js App Router **Node.js runtime** (`export const runtime = "nodejs";`).

---

## Endpoint

```text
POST /api/analyze
```

All other HTTP methods (`GET`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`) return **`405 Method Not Allowed`** with `Allow: POST`.

### Request Headers & Guards

- **Rate Limit:** Sliding-window per-IP limit of **`60` requests per `60` seconds** (bounded store up to `10,000` tracked IPs with stale-bucket eviction). Exceeding the limit returns **`429 Too Many Requests`** with a `Retry-After` header.
- **Content-Type:** Strictly requires `application/json` (parameters such as `; charset=utf-8` are accepted). Missing or any other media type returns **`415 Unsupported Media Type`**.
- **Maximum Request Size:** **`4,096` bytes (4 KB)**. Checked via `Content-Length` header and streaming UTF-8 byte count; larger payloads abort stream reading and return **`413 Payload Too Large`**.

---

## Request Body Schema

JSON object validated with `zod`:

| Field | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `a_mm` | `number` | Finite, `> 0` and `<= 10000` | Broad wall dimension $a$ in millimeters |
| `b_mm` | `number` | Finite, `> 0` and `<= 10000` | Narrow wall dimension $b$ in millimeters |
| `f_GHz` | `number` | Finite, `> 0` and `<= 10000` | Operating frequency $f$ in GHz |
| `m_max` | `integer` | Integer in `[0, 50]` | Upper bound for mode index $m$ |
| `n_max` | `integer` | Integer in `[0, 50]` | Upper bound for mode index $n$ |

**Cross-field rule:** `m_max === 0 && n_max === 0` is rejected with `400 Bad Request` (`"At least one mode index must be >= 1"`).

> Bounding `m_max` and `n_max` to `50` caps total generated modes at **5,100** ($2600\text{ TE} + 2500\text{ TM}$ when $m_{\max} = n_{\max} = 50$) to prevent CPU/browser exhaustion.

### Example Request

```json
{
  "a_mm": 22.86,
  "b_mm": 10.16,
  "f_GHz": 10,
  "m_max": 2,
  "n_max": 2
}
```

---

## Responses

### `200 OK` — `AnalysisResult`

Returns the complete sorted modal analysis payload defined in [`lib/waveguide/types.ts`](../lib/waveguide/types.ts):

```json
{
  "input": {
    "a_mm": 22.86,
    "b_mm": 10.16,
    "f_GHz": 10,
    "m_max": 2,
    "n_max": 2
  },
  "modes": [
    {
      "id": "TE10",
      "type": "TE",
      "m": 1,
      "n": 0,
      "fc_GHz": 6.557098152321779,
      "status": "Propagating",
      "beta": 158.23920562625976,
      "vp": 397074463.4894717,
      "vg": 226348739.77647156,
      "impedance": 498.96935613371955
    }
  ],
  "totalModes": 12,
  "teCount": 8,
  "tmCount": 4,
  "dominantMode": { "...": "first element of sorted modes" },
  "firstFiveModes": [ "...first up to 5 ModeRecord entries..." ],
  "degenerateGroups": [
    { "fc_GHz": 16.145507943401195, "modes": ["TE11", "TM11"] },
    { "fc_GHz": 19.736470215362958, "modes": ["TE21", "TM21"] }
  ],
  "propagatingCount": 1,
  "highestVpModes": [ "...ModeRecord[] tying for max vp..." ],
  "lowestVgModes": [ "...ModeRecord[] tying for min vg..." ],
  "metrics": {
    "sortAlgorithm": "Merge Sort",
    "sortTimeMs": 0.12,
    "comparisons": 31
  }
}
```

> For any mode with `"status": "Evanescent"` ($f \le f_c$), `beta`, `vp`, `vg`, and `impedance` are strictly `null`.

### Error Responses

| Status | Cause | Body Shape |
| :--- | :--- | :--- |
| `400 Bad Request` | Invalid JSON payload, non-object JSON, Zod schema failure, `m_max === 0 && n_max === 0`, or sub-atomic dimensions producing non-finite $f_c$ | `{ "error": "...", "details"?: [{ "path": "...", "message": "..." }] }` |
| `405 Method Not Allowed` | Non-POST HTTP method (`Allow: POST` header set) | `{ "error": "Method not allowed" }` |
| `413 Payload Too Large` | Request body exceeds `4,096` bytes | `{ "error": "Request body exceeds maximum allowed size" }` |
| `415 Unsupported Media Type` | Missing or non-`application/json` `Content-Type` header | `{ "error": "Unsupported Content-Type; expected application/json" }` |
| `429 Too Many Requests` | Per-IP rate limit exceeded (`Retry-After` header set) | `{ "error": "Too many requests. Please try again shortly." }` |
| `500 Internal Server Error` | Unexpected server exception (no stack traces leaked) | `{ "error": "Internal server error" }` |

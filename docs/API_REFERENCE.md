# API Reference — `POST /api/analyze`

The backend exposes a single stateless analysis endpoint implemented in [`app/api/analyze/route.ts`](../app/api/analyze/route.ts) using the Next.js App Router **Node.js runtime** (`export const runtime = "nodejs";`).

---

## Endpoint

```text
POST /api/analyze
```

### Request Headers & Guards

- **Content-Type:** Accepts `application/json`, `*+json`, `text/plain`, or omitted `Content-Type` (if body is valid JSON). Any other media type (e.g., `application/xml`) returns **`415 Unsupported Media Type`**.
- **Maximum Request Size:** **`16,384` bytes (16 KB)**. Checked via `Content-Length` header and actual UTF-8 byte length; larger payloads return **`413 Payload Too Large`**.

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
| `400 Bad Request` | Invalid JSON payload, Zod schema failure, `m_max === 0 && n_max === 0`, or sub-atomic dimensions producing non-finite $f_c$ | `{ "error": "...", "details"?: [{ "path": "...", "message": "..." }] }` |
| `413 Payload Too Large` | Request body exceeds `16,384` bytes | `{ "error": "Request body exceeds maximum allowed size" }` |
| `415 Unsupported Media Type` | Disallowed `Content-Type` header | `{ "error": "Unsupported Content-Type; expected application/json" }` |
| `500 Internal Server Error` | Unexpected server exception (no stack traces leaked) | `{ "error": "Internal server error" }` |

# Local Setup & Troubleshooting Guide — wvmodule

This guide covers everything needed to run, test, and inspect **wvmodule** locally on Windows, macOS, or Linux.

---

## 1. Prerequisites

| Tool | Required Version | Notes |
| :--- | :--- | :--- |
| **Node.js** | **20+** (22 LTS recommended) | `.nvmrc` and `.node-version` in `WGA/` specify `22`. |
| **npm** | **10+** | Bundled with Node.js. |
| **Git** | Optional | Only needed if cloning or checking repository status. |

### Environment Variables & External Services

- **Zero secret API keys, tokens, or databases are required.**
- All physics calculations, custom DSA routines, 3D/2D field sampling, and RF network sweeps execute locally in the Next.js Node.js API route (`POST /api/analyze`) and in the browser.
- Optional public configuration is documented in `WGA/.env.example`:
  - `NEXT_PUBLIC_SITE_URL=https://wvmodule.vercel.app` (used by `metadataBase` and OpenGraph metadata in `app/layout.tsx`).
- Note: `app/layout.tsx` uses `next/font/google` to load `IBM Plex Sans` and `JetBrains Mono`. An internet connection is helpful during the first dev/build run so Next.js can fetch/cache those fonts.

---

## 2. Installation & Running Locally

All commands must be run inside the `WGA/` directory (where `package.json` resides):

```bash
cd WGA
npm install
npm run dev
```

Once the server prints that it is ready, open:

- **App URL:** [http://localhost:3000](http://localhost:3000)

### Running on a Custom Port

If port `3000` is already in use:

```bash
# macOS / Linux / Git Bash
npx next dev --turbopack -p 3001

# or using npm:
npm run dev -- -p 3001
```

### Running a Production Build Locally

```bash
cd WGA
npm run build
npm run start
```

---

## 3. Verifying the Project

Run the full quality and test suite inside `WGA/`:

```bash
npx tsc --noEmit    # TypeScript strict check
npm run lint        # ESLint (next/core-web-vitals + next/typescript)
npx vitest run      # Vitest suite (also available via npm run test)
npm run build       # Production Next.js build with Turbopack
```

---

## 4. Testing the API Directly

With the dev or production server running on `http://localhost:3000`:

### macOS / Linux / Git Bash (`curl`)

```bash
curl -s -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"a_mm":22.86,"b_mm":10.16,"f_GHz":10,"m_max":2,"n_max":2}'
```

### Windows PowerShell (`Invoke-RestMethod`)

```powershell
$body = @{
  a_mm = 22.86
  b_mm = 10.16
  f_GHz = 10
  m_max = 2
  n_max = 2
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/analyze" `
  -Method Post `
  -ContentType "application/json" `
  -Body $body
```

---

## 5. Browser State (Theme & Onboarding Tour)

The UI stores two small preferences in `window.localStorage`:

- `waveguide_theme_v1` — `"light"` or `"dark"` (defaults to `"light"` if unset).
- `waveguide_tour_completed_v2` — `"true"` once the 7-step onboarding tour is finished or skipped.

To replay the automatic first-visit onboarding tour, click the **? Tour** button in the top navigation bar, or clear `waveguide_tour_completed_v2` in your browser DevTools Application/Storage tab.

---

## 6. Troubleshooting

### Windows PowerShell: `npm.ps1 cannot be loaded because running scripts is disabled`

On Windows systems with restricted PowerShell execution policies, running `npm` or `npx` in PowerShell fails with `PSSecurityException`. Use any of these solutions:

1. **Use `.cmd` wrappers directly (no policy change needed):**
   ```powershell
   cd WGA
   npm.cmd install
   npm.cmd run dev
   npm.cmd run test
   ```
2. **Or run commands in Command Prompt (`cmd.exe`) / Git Bash.**
3. **Or allow local scripts for your current Windows user:**
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
   ```

### Running `npm` in the Wrong Directory (Repository Root Instead of `WGA/`)

`package.json` lives inside `WGA/`. Always `cd WGA` before running any `npm` command.

### Port `3000` Already in Use

Start Next.js on another port (`npm run dev -- -p 3001`, or `npm.cmd run dev -- -p 3001` in PowerShell) and open `http://localhost:3001`.

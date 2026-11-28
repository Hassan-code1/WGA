# wvmodule — Product Capabilities & Feature Catalog

**wvmodule** is a standalone rectangular waveguide propagation and RF engineering workbench built around four progressive stages and a persistent geometry dock.

---

## Geometry & Mode Generation
- **Interactive Geometry Dock (`components/GeometryDock.tsx`, `components/InputForm.tsx`):** Configure broad wall $a$ (mm), narrow wall $b$ (mm), operating frequency $f$ (GHz), and sweep bounds $m_{\max}, n_{\max} \in [0, 50]$ (up to $5{,}100$ modes), plus instant **WR-90**, **WR-137**, and **WR-62** presets.
- **Boundary & Aspect Validation:** Enforces finite positive physical dimensions, integer mode bounds (requiring at least one index $\ge 1$), unique mode IDs (`TE10`, `TM11`, comma-delimited `TE1,10`), and an informational advisory when $a < b$.
- **Live Single-Mode Bandwidth Strip (`lib/waveguide/workflow.ts`):** Computes $[f_{c1}, f_{c2}]$, usable bandwidth, and operating regime (`Single-Mode`, `Below Cutoff`, `Overmoded`, or `Degenerate Dominant`) in real time.

## Cutoff Spectrum & Propagation Parameters
- **Exact Modal Cutoff & Classification (`lib/waveguide/physics.ts`, `lib/waveguide/analyzer.ts`):** Evaluates $f_c$ for all valid $\text{TE}_{mn}$ and $\text{TM}_{mn}$ modes, identifies the dominant mode, and computes $\beta$, $v_p$, $v_g$, $Z_{\text{TE}}$, and $Z_{\text{TM}}$ for propagating modes while keeping evanescent parameters strictly `null`.
- **Custom Stable Merge Sort (`lib/waveguide/algorithms.ts`):** Sorts modes ascending by $f_c$ in $O(N \log N)$ time with stability (`TEmn` before `TMmn` on equal cutoffs), reporting live sort time (`ms`) and comparison counts in `components/ComplexitySection.tsx`.
- **Degenerate Clustering & Tie-Safe Extremes (`components/TopModesAndDegenerates.tsx`, `components/SummaryCards.tsx`):** Groups degenerate modes within $\varepsilon = 10^{-4}\text{ GHz}$ in a single $O(N)$ pass, highlights the first 5 modes, and displays tie-safe highest-$v_p$ and lowest-$v_g$ modes with one-click clipboard copy.
- **Paginated Cutoff Spectrum (`components/SpectrumChart.tsx`):** Theme-aware Recharts bar chart comparing modal $f_c$ against the operating frequency reference line, paginated at 40 bars per page.

## Mode Explorer & Filter Engine
- **Composable Search & Binary-Search Filters (`lib/waveguide/filtering.ts`, `components/SearchFilterPanel.tsx`):** Chains `findModesBelowFrequency` ($O(\log N + k)$) $\rightarrow$ `findModesInRange` ($O(\log N + k)$) $\rightarrow$ `searchModesByPrefix` ($O(N)$) with AND semantics, active filter pills, match counter badge, and invalid-range detection.
- **Modal Propagation Table & Safe Export (`components/ModesTable.tsx`, `lib/waveguide/csv.ts`):** Displays paginated or full sorted modal rows with per-row clipboard copy, **View Fields** quick-jump to Stage 3, RFC-4180 formula-safe CSV export, and unified `@media print` A4 report generation (`components/PrintGeometrySummary.tsx`).

## Interactive 3D/2D Maxwell Field Visualizer
- **Analytical Field Engine (`lib/waveguide/fields.ts`, `components/FieldPatternViewer.tsx`):** HiDPI HTML5 Canvas renderer supporting an interactive **3D Block (CST View)** with CST Jet colormap, orbit rotation, zoom, and phase animation, plus **2D XY Cross-Section**, **XZ Top**, and **YZ Side** planes.
- **Field Inspection Tools:** Toggle E-field vectors, H-field vectors, intensity heatmap, out-of-plane `⊙`/`⊗` glyphs, and a "How to Identify This Mode" guide showing lobe counts $(m, n)$.

## RF Network Lab (S-Parameters, VSWR & Smith Chart)
- **2-Port ABCD Sweep Engine (`lib/waveguide/rfNetwork.ts`, `components/RfNetworkLab.tsx`):** Performs a 120-point sweep over $[0.5 f_c, 2.0 f_c]$ computing $S_{11}/S_{21}$ (**dB / Linear** scale toggle), $Z_{\text{in}}$, $\Gamma_{\text{in}}$, and VSWR with a `2.0` threshold reference line.
- **Configurable Terminations & Smith Chart (`components/SmithChart.tsx`):** Supports waveguide length $L$, port impedance $Z_0$ (`Auto @ f` or custom), load presets (`Matched`, `2:1 Mismatch`, `Inductive Load`, or custom $R_L + jX_L$), and an interactive custom SVG Smith Chart with live $z = r + jx$ hover readouts.

## Production Polish & Accessibility
- **Theme Engine & Branding (`components/ThemeProvider.tsx`, `components/BrandLogo.tsx`, `components/WorkbenchHeader.tsx`):** FOUC-free Light ("CST Studio Suite") and Dark ("Dark CAD") themes, crisp `/logoWvmodule.svg` mark with geometric SVG fallback, and unified Light-mode `@media print` output.
- **Guided Onboarding (`components/OnboardingTour.tsx`):** 7-step tab-aware spotlight tour with keyboard navigation (`Escape`, `ArrowLeft`, `ArrowRight`) and `Tab` focus trapping.

import type { Metadata } from "next";
import { IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-ibm-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('waveguide_theme_v1');var d=t==='dark';var r=document.documentElement;if(d){r.classList.add('dark');r.style.colorScheme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';}}catch(e){}})();`;

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://wvmodule.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "wvmodule — Rectangular Waveguide Propagation & RF Lab",
  description:
    "Standalone RF and microwave engineering workbench for air-filled rectangular waveguides: modal cutoff solver, custom Merge Sort & Binary Search filter engine, interactive 3D/2D Maxwell E/H field visualizer, and 2-port S-Parameter, VSWR, and Smith Chart RF Lab.",
  keywords: [
    "wvmodule",
    "rectangular waveguide",
    "RF engineering",
    "microwave lab",
    "TE TM modes",
    "cutoff frequency",
    "Smith chart",
    "S-parameters",
    "VSWR",
    "Maxwell field visualizer",
    "WR-90",
  ],
  authors: [{ name: "Hassan Khan", url: "https://github.com/Hassan-code1" }],
  icons: {
    icon: [
      { url: "/logoWvmodule.svg", type: "image/svg+xml" },
    ],
    shortcut: "/logoWvmodule.svg",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "wvmodule",
    title: "wvmodule — Rectangular Waveguide Propagation & RF Lab",
    description:
      "Precision RF/microwave mode solver, custom Merge Sort & Binary Search filter engine, 3D/2D Maxwell E/H field visualizer, and S-Parameter / VSWR / Smith Chart RF Lab.",
    images: [
      {
        url: "/logoWvmodule.svg",
        alt: "wvmodule — Rectangular Waveguide Propagation & RF Lab",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "wvmodule — Rectangular Waveguide Propagation & RF Lab",
    description:
      "Precision RF/microwave mode solver, 3D/2D Maxwell E/H field visualizer, and S-Parameter / VSWR / Smith Chart RF Lab.",
    images: ["/logoWvmodule.svg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script>{THEME_INIT_SCRIPT}</script>
      </head>
      <body
        className={`${ibmPlexSans.variable} ${jetbrainsMono.variable} min-h-screen antialiased`}
      >
        <ThemeProvider>{children}</ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}

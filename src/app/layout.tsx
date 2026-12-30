import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Space_Mono } from "next/font/google";
import "@/styles/globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
});

const SITE_DESCRIPTION =
  "InspiHer{Tech} v5.0 by the IEEE WIE Student Branch Affinity Group of SLTC. View the roadmap, register your team, and receive individual QR event passes.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.inspiher.tech"),
  title: {
    default: "InspiHer{Tech} v5.0 | IEEE WIE SLTC",
    template: "%s | InspiHer{Tech}",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "InspiHer{Tech} v5.0",
    "Agentic AI for Sustainability",
    "IEEE WIE SLTC",
    "SLTC Padukka",
    "AI Hackathon Sri Lanka",
    "AgentXplore",
    "Agent Forge",
    "AgentPulse",
    "Agentrix",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://www.inspiher.tech",
    siteName: "InspiHer{Tech} v5.0",
    title: "InspiHer{Tech} v5.0 | IEEE WIE SLTC",
    description: SITE_DESCRIPTION,
    locale: "en_US",
    images: [
      {
        url: "/images/inspiher-logo.png",
        alt: "InspiHer{Tech} v5.0 | IEEE WIE SLTC",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "InspiHer{Tech} v5.0 | IEEE WIE SLTC",
    description: SITE_DESCRIPTION,
    images: ["/images/inspiher-logo.png"],
  },
  /**
   * Temporary icon metadata while awaiting the PV head's final square brand icon.
   *
   * Expected Next.js App Router drop-in file slots (place in `src/app/`):
   * - `src/app/favicon.ico`    (multi-size 16x16 + 32x32 + 48x48 .ico)
   * - `src/app/icon.png`       (512x512 square PNG exported from 1024x1024 master)
   * - `src/app/apple-icon.png` (180x180 square PNG for iOS home screen)
   * - `src/app/icon.svg`       (optional square vector SVG, if delivered)
   *
   * Once those files are added under `src/app/`:
   * 1. Remove this `icons` block so Next.js file conventions emit clean,
   *    non-duplicate `<link>` tags with exact `sizes` and `type`.
   * 2. Remove the temporary icon fallback rewrites in `next.config.ts`.
   */
  icons: {
    icon: [{ url: "/images/inspiher-logo.png", type: "image/png" }],
    shortcut: [{ url: "/favicon.ico" }],
    apple: [{ url: "/apple-icon.png", type: "image/png" }],
  },
  verification: {
    other: {
      "msvalidate.01": "9C6514E145D3F493B090FFF17E4AEB71",
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${spaceMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'document.documentElement.classList.add("js");if(window.matchMedia("(min-width:1000px) and (min-aspect-ratio:6/5) and (min-height:520px)").matches){document.documentElement.classList.add("journey");}if("scrollRestoration"in history){history.scrollRestoration="manual";}window.scrollTo(0,0);',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}


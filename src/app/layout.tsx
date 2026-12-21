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

export const metadata: Metadata = {
  metadataBase: new URL("https://inspiher.tech"),
  title: "InspiHER{Tech} V5.0 — Agentic AI for Sustainability | IEEE WIE SLTC",
  description:
    "Flagship Agentic AI for Sustainability competition and InspiHER{AgentXplore} workshop series by IEEE WIE Student Branch Affinity Group of SLTC. Finals at FF8 Hall, SLTC Premises, Padukka on 13 Feb 2027.",
  keywords: [
    "InspiHER{Tech} V5.0",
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
    url: "https://inspiher.tech",
    siteName: "InspiHER{Tech} V5.0",
    title: "InspiHER{Tech} V5.0 — Agentic AI for Sustainability | IEEE WIE SLTC",
    description:
      "InspiHER{AgentXplore} workshops (8, 11, 30 Jan 2027) and three Agentic AI competition phases culminating at FF8 Hall, SLTC Premises, Padukka on 13 Feb 2027.",
    locale: "en_US",
    images: [
      {
        url: "/images/inspiher-logo.png",
        alt: "InspiHER{Tech} V5.0 — IEEE WIE SLTC",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "InspiHER{Tech} V5.0 — Agentic AI for Sustainability",
    description:
      "Flagship Agentic AI coding competition & workshop series by IEEE WIE SLTC. Finals on 13 Feb 2027 at FF8 Hall, SLTC Premises, Padukka.",
    images: ["/images/inspiher-logo.png"],
  },
  icons: {
    icon: "/images/inspiher-logo.png",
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
            __html: 'document.documentElement.classList.add("js")',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}


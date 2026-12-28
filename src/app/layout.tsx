import type { Metadata, Viewport } from "next";
import { Anek_Tamil, Yaldevi } from "next/font/google";
import { POLICY } from "@/lib/policy";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

// Yaldevi was drawn in Sri Lanka by Mooniak, and named after the Jaffna train.
const yaldevi = Yaldevi({
  variable: "--font-yaldevi",
  subsets: ["latin", "sinhala"],
  display: "swap",
});

const tamil = Anek_Tamil({
  variable: "--font-tamil",
  subsets: ["tamil"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(new URL(SITE_URL).origin),
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: { type: "website", siteName: "LK Tax", url: `${SITE_URL}/`, locale: "en_LK", alternateLocale: ["si_LK", "ta_LK"] },
  referrer: "strict-origin-when-cross-origin",
  formatDetection: { telephone: false },
  twitter: { card: "summary_large_image" },
  title: "LK Tax: see where your salary goes",
  description:
    "A map of your money in Sri Lanka: income tax, EPF, VAT and import taxes, and how it all compares with 194 other countries. In English, Sinhala and Tamil.",
  keywords: [
    "Sri Lanka tax calculator",
    "APIT calculator Sri Lanka",
    "EPF ETF calculator Sri Lanka",
    "Sri Lanka salary calculator 2026 2027",
    "Sri Lanka Budget 2027 tax",
    "net to gross Sri Lanka",
    "ශ්‍රී ලංකා ආදායම් බදු ගණකය",
    "இலங்கை வருமான வரி கணிப்பான்",
    "freelancer tax Sri Lanka 15%",
  ],
};

export const viewport: Viewport = {
  themeColor: "#0b1b30",
};

// Runs before first paint, so a chosen theme or language never flashes
const startScript = `try{var h=document.documentElement,t=localStorage.getItem("colours"),l=localStorage.getItem("lang")||(navigator.language||"").slice(0,2);if(t)h.dataset.theme=t;if(l==="si"||l==="ta")h.lang=l}catch(e){}`;

// Tells search engines what this is
const about = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "LK Tax",
  url: `${SITE_URL}/`,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any",
  inLanguage: ["en", "si", "ta"],
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: 0, priceCurrency: "LKR" },
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${yaldevi.variable} ${tamil.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* The development server needs more freedom than this allows */}
        {process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={POLICY} />}
        <script dangerouslySetInnerHTML={{ __html: startScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: about }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}

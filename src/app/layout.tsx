import type { Metadata, Viewport } from "next";
import { Anek_Tamil, Yaldevi } from "next/font/google";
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
  metadataBase: new URL(process.env.SITE_URL || "https://amilawjsr.github.io"),
  twitter: { card: "summary_large_image" },
  title: "LK Tax: see where your salary goes",
  description:
    "Sri Lanka income tax, EPF and ETF, drawn rupee by rupee. In English, Sinhala and Tamil. See what you keep, what a raise is really worth, what Budget 2027 changes, and what to do next.",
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
  themeColor: "#062a1e",
};

// Runs before first paint, so a chosen theme or language never flashes
const startScript = `try{var h=document.documentElement,t=localStorage.getItem("colours"),l=localStorage.getItem("lang")||(navigator.language||"").slice(0,2);if(t)h.dataset.theme=t;if(l==="si"||l==="ta")h.lang=l}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${yaldevi.variable} ${tamil.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: startScript }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}

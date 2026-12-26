import type { Metadata, Viewport } from "next";
import { Yaldevi } from "next/font/google";
import "./globals.css";

// Yaldevi was drawn in Sri Lanka by Mooniak, and named after the Jaffna train.
const yaldevi = Yaldevi({
  variable: "--font-yaldevi",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "LK Tax: see where your salary goes",
  description:
    "Sri Lanka income tax, EPF and ETF, drawn rupee by rupee. See what you keep, what a raise is really worth, what Budget 2027 changes, and what to do next.",
  keywords: [
    "Sri Lanka tax calculator",
    "APIT calculator Sri Lanka",
    "EPF ETF calculator Sri Lanka",
    "Sri Lanka salary calculator 2026 2027",
    "Sri Lanka Budget 2027 tax",
    "net to gross Sri Lanka",
    "freelancer tax Sri Lanka 15%",
  ],
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9f2f0" },
    { media: "(prefers-color-scheme: dark)", color: "#06212a" },
  ],
};

// Runs before first paint so a dark-mode visitor never sees a light flash
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${yaldevi.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">{children}</body>
    </html>
  );
}

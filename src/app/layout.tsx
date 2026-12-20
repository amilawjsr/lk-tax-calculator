import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "LK Tax Calculator — Sri Lanka APIT, EPF/ETF & Career Salary Canvas",
  description:
    "Minimalist, interactive Sri Lanka personal income tax (APIT) calculator for FY 2025/26, Budget 2027, and 15% Foreign Service Exports. Compute Gross-to-Net, Net-to-Gross, EPF/ETF, job-change raises, and 5-year career wealth.",
  keywords: [
    "Sri Lanka tax calculator",
    "APIT calculator Sri Lanka",
    "EPF ETF calculator Sri Lanka",
    "Sri Lanka salary calculator 2025 2026",
    "Sri Lanka Budget 2027 tax",
    "Net to Gross Sri Lanka",
    "LK Tax Calculator",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-[var(--bg-canvas)] text-[var(--fg-primary)] font-sans selection:bg-[var(--fg-primary)] selection:text-[var(--bg-surface)]">
        {children}
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TopBar } from "@/components/TopBar";
import { Footer } from "@/components/Footer";
import { dataset } from "@/lib/data";
import "./globals.css";

// Self-hosted through next/font: the browser asks Google for nothing (build brief, section 3).
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: {
    default: "DLNS Predictor",
    template: "%s | DLNS Predictor",
  },
  description: "Win chances for Deadlock Night Shift matches: who is favoured, by how much and why, and how the draft moves it.",
};

export const viewport: Viewport = { themeColor: "#161b22", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  const dataLabel = dataset.sample ? "Sample data" : `Data up to ${dataset.dataUpTo}`;
  return (
    <html lang="en-GB" className={inter.variable}>
      <body className="min-h-screen">
        <a
          href="#main"
          className="absolute left-2 top-2 z-50 -translate-y-20 rounded bg-ink px-3 py-2 font-semibold text-ground no-underline focus:translate-y-0"
        >
          Skip to content
        </a>
        <TopBar dataLabel={dataLabel} />
        <main id="main" tabIndex={-1} className="page-x mx-auto flex max-w-[1280px] flex-col gap-6 pt-6 pb-12 focus:outline-none">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}

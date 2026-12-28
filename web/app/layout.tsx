import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TopBar } from "@/components/TopBar";
import { Footer } from "@/components/Footer";
import { dataset } from "@/lib/data";
import { formatDay } from "@/lib/format";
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
  const dataLabel = dataset.sample ? "Sample data" : dataset.dataUpTo ? `Data up to ${formatDay(dataset.dataUpTo)}` : "No finished matches yet";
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
        <main id="main" tabIndex={-1} className="page-x pt-6 pb-12 focus:outline-none">
          {/* 1280px of content plus the side padding, as in the design. */}
          <div className="mx-auto flex max-w-[1280px] flex-col gap-6">{children}</div>
        </main>
        <Footer />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: "SkillHub — Trusted Registry for AI Agent Skills & MCP Servers",
  description:
    "Crawls, safety-scans, categorizes, and benchmarks AI agent skills and MCP servers with pinned-SHA verification, permission labels, and a hosted remote MCP server.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col relative overflow-x-clip">
        <Navbar />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>
        <Footer />
      </body>
    </html>
  );
}

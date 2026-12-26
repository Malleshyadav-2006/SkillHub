import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { SparkleDoodle, StarburstDoodle } from "./Doodles";

export function Footer() {
  return (
    <footer className="mt-16 px-3 sm:px-6 pb-8">
      <div className="max-w-6xl mx-auto lime-hero-surface border-[2.5px] border-[#111114] rounded-[26px] shadow-[6px_6px_0_#111114] p-7 sm:p-10 relative overflow-hidden">
        <StarburstDoodle className="absolute -top-3 -right-3 w-16 h-16 opacity-90 pointer-events-none" />
        <SparkleDoodle className="hidden sm:block absolute bottom-5 right-10 w-8 h-8 pointer-events-none" fill="#FFFFFF" />

        <div className="grid sm:grid-cols-3 gap-8 text-xs text-[#111114] relative z-10">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 bg-white border-2 border-[#111114] rounded-xl px-3 py-1.5 shadow-[3px_3px_0_#111114] font-extrabold text-sm">
              <ShieldCheck className="h-4.5 w-4.5 stroke-[2.5]" />
              SkillHub
            </div>
            <p className="leading-relaxed font-medium text-[#1b1d22] max-w-xs">
              Automated static safety signals, never verdicts. We never re-host author code — every install links upstream,
              pins the exact scanned commit SHA, and verifies SHA-256 tree hashes.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-mono-code font-bold uppercase tracking-wider text-[#111114]">
              Registry
            </div>
            <ul className="space-y-1.5 font-semibold">
              <li>
                <Link href="/search" className="hover:underline underline-offset-4">
                  Explore skills &amp; MCP servers
                </Link>
              </li>
              <li>
                <Link href="/stats" className="hover:underline underline-offset-4">
                  Live safety stats
                </Link>
              </li>
              <li>
                <Link href="/methodology" className="hover:underline underline-offset-4">
                  Scoring methodology
                </Link>
              </li>
              <li>
                <Link href="/author" className="hover:underline underline-offset-4">
                  Claim a repository
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-mono-code font-bold uppercase tracking-wider text-[#111114]">
              Developers &amp; Trust
            </div>
            <ul className="space-y-1.5 font-semibold">
              <li>
                <a
                  href="https://skillhub-api.malleshyadav49712.workers.dev/mcp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline underline-offset-4 font-mono-code"
                >
                  Remote MCP (/mcp)
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/Malleshyadav-2006/SkillHub"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline underline-offset-4"
                >
                  Source on GitHub
                </a>
              </li>
              <li>
                <Link href="/submit" className="hover:underline underline-offset-4">
                  Submit a repository
                </Link>
              </li>
              <li>
                <Link href="/submit#takedown" className="hover:underline underline-offset-4">
                  Takedown / Opt-out
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}

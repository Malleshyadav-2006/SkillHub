import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-[#1a2230] mt-20 bg-[#05070a]/70">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid sm:grid-cols-3 gap-8 text-xs text-[#7f8ca0]">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-white font-semibold text-sm">
            <ShieldCheck className="h-4 w-4 text-sky-400" />
            SkillHub
          </div>
          <p className="leading-relaxed">
            Automated static safety signals, never verdicts. We never re-host author code — every install links upstream,
            pins the exact scanned commit SHA, and verifies SHA-256 tree hashes.
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-mono-code uppercase tracking-wider text-[#b6c2d2]">Registry</div>
          <ul className="space-y-1.5">
            <li><Link href="/search" className="hover:text-white transition">Explore skills &amp; MCP servers</Link></li>
            <li><Link href="/stats" className="hover:text-white transition">Live safety stats</Link></li>
            <li><Link href="/methodology" className="hover:text-white transition">Scoring methodology</Link></li>
            <li><Link href="/author" className="hover:text-white transition">Claim a repository</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-mono-code uppercase tracking-wider text-[#b6c2d2]">Developers &amp; Trust</div>
          <ul className="space-y-1.5">
            <li>
              <a
                href="https://skillhub-api.malleshyadav49712.workers.dev/mcp"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-sky-300 transition font-mono-code"
              >
                Remote MCP (/mcp)
              </a>
            </li>
            <li>
              <a
                href="https://github.com/Malleshyadav-2006/SkillHub"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition"
              >
                Source on GitHub
              </a>
            </li>
            <li><Link href="/submit" className="hover:text-white transition">Submit a repository</Link></li>
            <li><Link href="/submit#takedown" className="hover:text-white transition">Takedown / Opt-out</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

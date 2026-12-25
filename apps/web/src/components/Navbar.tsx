import Link from "next/link";
import { ShieldCheck } from "lucide-react";

const LINKS = [
  { href: "/search", label: "Explore" },
  { href: "/stats", label: "Stats" },
  { href: "/methodology", label: "Methodology" },
  { href: "/author", label: "Authors" },
  { href: "/submit", label: "Submit" },
  { href: "/admin", label: "Ops" },
];

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#232a36] bg-[#090b0f]/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="h-8 w-8 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400 group-hover:border-sky-400/60 transition">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <span className="font-semibold tracking-tight text-[#f0f4fa]">SkillHub</span>
          <span className="hidden sm:inline-block text-[10px] font-mono-code uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-[#8b95a7]">
            registry v1
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2 text-sm">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="px-2.5 py-1.5 rounded-lg text-[#9aa5b6] hover:text-white hover:bg-[#171c26] transition"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

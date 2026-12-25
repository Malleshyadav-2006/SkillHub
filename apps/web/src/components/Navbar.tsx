"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Plus, ShieldCheck, X } from "lucide-react";

const LINKS = [
  { href: "/search", label: "Explore" },
  { href: "/stats", label: "Stats" },
  { href: "/methodology", label: "Methodology" },
  { href: "/author", label: "Authors" },
  { href: "/admin", label: "Ops" },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-[#1b2330]/90 bg-[#06080c]/82 backdrop-blur-xl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="h-8.5 w-8.5 rounded-xl bg-gradient-to-br from-sky-400/25 via-sky-500/15 to-emerald-400/10 border border-sky-400/35 flex items-center justify-center text-sky-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] group-hover:border-sky-300/60 transition">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold tracking-tight text-[15px] text-white">SkillHub</span>
            <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono-code font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              rules v1.1
            </span>
          </div>
        </Link>

        <nav className="hidden sm:flex items-center gap-1 text-[13px] font-medium">
          {LINKS.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-1.5 rounded-lg transition ${
                  active
                    ? "bg-[#151c28] text-white border border-[#2a3548] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                    : "text-[#8e9cb2] hover:text-white hover:bg-[#101620] border border-transparent"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <Link
            href="/submit"
            className="ml-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-[#04111b] font-semibold text-xs transition shadow-[0_1px_12px_rgba(56,189,248,0.28)]"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Submit Repo
          </Link>
        </nav>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen((v) => !v)}
          className="sm:hidden p-2 rounded-lg bg-[#101620] border border-[#1e2633] text-[#c8d2e2] cursor-pointer"
        >
          {mobileOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="sm:hidden border-t border-[#1b2330] bg-[#080b10]/98 backdrop-blur-xl px-4 py-3 space-y-1">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className={`block px-3 py-2 rounded-lg text-sm font-medium ${
                isActive(link.href)
                  ? "bg-[#151c28] text-white border border-[#2a3548]"
                  : "text-[#9aa7bc] hover:text-white hover:bg-[#101620]"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/submit"
            onClick={() => setMobileOpen(false)}
            className="mt-2 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-400 text-[#04111b] font-semibold text-sm"
          >
            <Plus className="h-4 w-4" /> Submit Repo
          </Link>
        </div>
      )}
    </header>
  );
}

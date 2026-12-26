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
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
      <div className="max-w-6xl mx-auto comic-card px-3.5 sm:px-5 h-15 flex items-center justify-between gap-4 bg-white/95 backdrop-blur-md">
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="h-9 w-9 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] shadow-[2.5px_2.5px_0_#111114] flex items-center justify-center text-[#111114] group-hover:-rotate-3 transition-transform">
            <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold tracking-tight text-[17px] text-[#111114]">SkillHub</span>
            <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-[#EFFFAD] border-2 border-[#111114] text-[#111114]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#111114] animate-pulse" />
              v1.1
            </span>
          </div>
        </Link>

        <nav className="hidden sm:flex items-center gap-1.5 text-[13px] font-bold">
          {LINKS.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3 py-1.5 rounded-xl border-2 transition ${
                  active
                    ? "bg-[#111114] text-[#C8FA2E] border-[#111114] shadow-[2px_2px_0_#C8FA2E]"
                    : "text-[#111114] border-transparent hover:border-[#111114] hover:bg-[#F3F6EA]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <Link
            href="/submit"
            className="ml-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 comic-btn-lime text-xs"
          >
            <Plus className="h-3.5 w-3.5 stroke-[3]" />
            Submit Repo
          </Link>
        </nav>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          onClick={() => setMobileOpen((v) => !v)}
          className="sm:hidden p-2 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] shadow-[2.5px_2.5px_0_#111114] text-[#111114] cursor-pointer"
        >
          {mobileOpen ? <X className="h-4.5 w-4.5 stroke-[2.5]" /> : <Menu className="h-4.5 w-4.5 stroke-[2.5]" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="sm:hidden max-w-6xl mx-auto mt-2 comic-card p-3 space-y-1.5 bg-white">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className={`block px-3.5 py-2.5 rounded-xl text-sm font-bold border-2 ${
                isActive(link.href)
                  ? "bg-[#111114] text-[#C8FA2E] border-[#111114]"
                  : "text-[#111114] border-transparent hover:bg-[#F3F6EA] hover:border-[#111114]"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/submit"
            onClick={() => setMobileOpen(false)}
            className="mt-2 flex items-center justify-center gap-1.5 px-3.5 py-2.5 comic-btn-lime text-sm"
          >
            <Plus className="h-4 w-4 stroke-[3]" /> Submit Repo
          </Link>
        </div>
      )}
    </header>
  );
}

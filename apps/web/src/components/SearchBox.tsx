"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

export function SearchBox({ initialQuery = "", compact = false }: { initialQuery?: string; compact?: boolean }) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    router.push(`/search${qs}`);
  };

  return (
    <form onSubmit={onSubmit} className="relative w-full group">
      <div className="relative flex items-center rounded-2xl bg-[#0d1118]/95 border border-[#273245] shadow-[0_8px_30px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.04)] focus-within:border-sky-400/70 focus-within:shadow-[0_0_0_3px_rgba(56,189,248,0.14),0_10px_30px_-12px_rgba(0,0,0,0.9)] transition">
        <Search className="h-4.5 w-4.5 text-[#7f8ca0] group-focus-within:text-sky-400 ml-4 shrink-0 transition" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search skills or MCP servers (e.g. pdf, playwright, postgres)..."
          className={`w-full bg-transparent px-3 text-white placeholder:text-[#66758c] focus:outline-none ${
            compact ? "py-3 text-sm" : "py-4 text-sm sm:text-[15px]"
          }`}
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="p-1.5 text-[#7f8ca0] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {!query && !compact && (
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 mr-1 rounded-md bg-[#161d2b] border border-[#283346] text-[11px] font-mono-code text-[#7f8ca0]">
            /
          </kbd>
        )}
        <button
          type="submit"
          className={`mr-2 shrink-0 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#04111b] font-semibold transition cursor-pointer ${
            compact ? "px-3.5 py-1.5 text-xs" : "px-4.5 py-2 text-xs sm:text-sm"
          }`}
        >
          Search
        </button>
      </div>
    </form>
  );
}

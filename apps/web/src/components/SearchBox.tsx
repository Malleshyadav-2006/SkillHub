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
    <form onSubmit={onSubmit} className="relative w-full">
      <div className="comic-input relative flex items-center bg-white">
        <Search className="h-4.5 w-4.5 text-[#111114] stroke-[2.5] ml-4 shrink-0" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search skills or MCPs (pdf, playwright, postgres)..."
          className={`w-full bg-transparent px-3 text-[#111114] font-semibold placeholder:text-[#767c8c] placeholder:font-medium focus:outline-none ${
            compact ? "py-3 text-sm" : "py-3.5 text-sm sm:text-[15px]"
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
            className="p-1.5 text-[#585d6b] hover:text-[#111114] cursor-pointer"
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>
        )}
        {!query && !compact && (
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 mr-2 rounded-lg bg-[#F4F6EE] border-2 border-[#111114] text-[11px] font-mono-code font-bold text-[#111114]">
            /
          </kbd>
        )}
        <button
          type="submit"
          className={`mr-2 shrink-0 comic-btn-lime cursor-pointer ${
            compact ? "px-3.5 py-1.5 text-xs" : "px-4.5 py-2 text-xs sm:text-sm"
          }`}
        >
          Search
        </button>
      </div>
    </form>
  );
}

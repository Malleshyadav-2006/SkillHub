"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

export function SearchBox({ initialQuery = "", compact = false }: { initialQuery?: string; compact?: boolean }) {
  const [query, setQuery] = useState(initialQuery);
  const router = useRouter();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
    router.push(`/search${qs}`);
  };

  return (
    <form onSubmit={onSubmit} className="relative w-full">
      <Search className="h-4.5 w-4.5 text-[#8b95a7] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search skills or MCP servers (e.g. pdf tables, csv, json)..."
        className={`w-full pl-10 pr-24 rounded-xl bg-[#11151d] border border-[#2a3342] text-white placeholder:text-[#738096] focus:outline-none focus:border-sky-400/70 transition ${
          compact ? "py-2.5 text-sm" : "py-3.5 text-sm sm:text-base"
        }`}
      />
      <button
        type="submit"
        className="absolute right-2 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#041019] font-semibold text-xs transition cursor-pointer"
      >
        Search
      </button>
    </form>
  );
}

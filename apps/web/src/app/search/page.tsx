import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { ARTWORK } from "@/lib/artwork";
import { categoryLabel } from "@/lib/categories";
import { getStats, searchSkills } from "@/lib/server-api";
import { SparkleDoodle } from "@/components/Doodles";
import { SearchBox } from "@/components/SearchBox";
import { SkillCard } from "@/components/SkillCard";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pick = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");

  const q = pick("q");
  const kind = pick("kind");
  const min_safety = pick("min_safety");
  const category = pick("category");
  const area = pick("area");
  const license = pick("license");
  const sort = pick("sort") || "safety";
  const page = Math.max(1, Number.parseInt(pick("page") || "1", 10) || 1);
  const limit = 24;
  const offset = (page - 1) * limit;

  const [data, stats] = await Promise.all([
    searchSkills({ q, kind, min_safety, category, area, license, sort, limit, offset }).catch(() => ({
      items: [],
      total: 0,
    })),
    getStats().catch(() => null),
  ]);
  const totalPages = Math.max(1, Math.ceil(data.total / limit));
  const categoryEntries = Object.entries(stats?.categories ?? {}).sort((a, b) => b[1] - a[1]);
  const hasActiveFilters = Boolean(q || kind || min_safety || category || area || license || sort !== "safety");

  const buildUrl = (overrides: Record<string, string>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string> = { q, kind, min_safety, category, area, license, sort, page: "1", ...overrides };
    Object.entries(merged).forEach(([k, v]) => {
      if (v && !(k === "page" && v === "1")) next.set(k, v);
    });
    return `/search?${next.toString()}`;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Graphic Header Banner */}
      <div className="comic-card lime-hero-surface p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <SparkleDoodle className="hidden md:block absolute top-3 right-36 w-8 h-8 pointer-events-none" fill="#FFFFFF" />
        <div className="space-y-1.5 relative z-10">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111114]">
            Explore <span className="marker-white">registry</span>
          </h1>
          <p className="text-sm font-medium text-[#1b1e24]">
            Filter indexed skills and MCP servers by safety grade, category, kind, and popularity.
          </p>
        </div>
        <div className="flex items-center gap-3 relative z-10 shrink-0">
          <div className="hidden sm:block h-14 w-20 rounded-xl border-2 border-[#111114] overflow-hidden shadow-[3px_3px_0_#111114] bg-[#D6C8FF]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ARTWORK.browser.src} alt="" className="h-full w-full object-cover" />
          </div>
          <div className="px-4 py-2 rounded-2xl bg-white border-2 border-[#111114] shadow-[3px_3px_0_#111114] text-xs font-mono-code font-bold tabular-nums text-[#111114]">
            Showing <span className="font-extrabold">{data.items.length}</span> of{" "}
            <span className="font-extrabold">{data.total.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <SearchBox initialQuery={q} compact />

      {/* Primary Filter Bar */}
      <div className="comic-card-sm p-3.5 sm:p-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs bg-white">
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-[#111114]">Kind</span>
          <div className="inline-flex gap-1">
            {[
              { v: "", l: "All" },
              { v: "skill", l: "Skills" },
              { v: "mcp_server", l: "MCP" },
            ].map((opt) => (
              <Link
                key={opt.l}
                href={buildUrl({ kind: opt.v })}
                className={`px-3 py-1 rounded-xl font-bold border-2 transition ${
                  kind === opt.v
                    ? "bg-[#111114] text-[#C8FA2E] border-[#111114]"
                    : "bg-[#FAFBF6] text-[#111114] border-[#111114]/25 hover:border-[#111114]"
                }`}
              >
                {opt.l}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-extrabold text-[#111114]">Safety</span>
          <div className="inline-flex gap-1">
            {[
              { v: "", l: "Any" },
              { v: "green", l: "Green" },
              { v: "yellow", l: "Yellow+" },
            ].map((opt) => (
              <Link
                key={opt.l}
                href={buildUrl({ min_safety: opt.v })}
                className={`px-3 py-1 rounded-xl font-bold border-2 transition ${
                  min_safety === opt.v
                    ? opt.v === "green"
                      ? "bg-[#C8FA2E] text-[#111114] border-[#111114]"
                      : "bg-[#111114] text-[#C8FA2E] border-[#111114]"
                    : "bg-[#FAFBF6] text-[#111114] border-[#111114]/25 hover:border-[#111114]"
                }`}
              >
                {opt.l}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-extrabold text-[#111114]">Sort</span>
          <div className="inline-flex gap-1 flex-wrap">
            {[
              { v: "safety", l: "Safest" },
              { v: "stars", l: "Stars" },
              { v: "performance", l: "Perf" },
              { v: "flagged", l: "Flagged" },
            ].map((opt) => (
              <Link
                key={opt.v}
                href={buildUrl({ sort: opt.v })}
                className={`px-3 py-1 rounded-xl font-bold border-2 transition ${
                  sort === opt.v
                    ? "bg-[#111114] text-[#C8FA2E] border-[#111114]"
                    : "bg-[#FAFBF6] text-[#111114] border-[#111114]/25 hover:border-[#111114]"
                }`}
              >
                {opt.l}
              </Link>
            ))}
          </div>
        </div>

        {hasActiveFilters && (
          <Link
            href="/search"
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FFD1DA] border-2 border-[#111114] text-[#111114] font-extrabold hover:brightness-95 transition"
          >
            <RotateCcw className="h-3.5 w-3.5 stroke-[2.5]" /> Reset
          </Link>
        )}
      </div>

      {/* Category Chips */}
      {categoryEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href={buildUrl({ category: "" })}
            className={`px-3.5 py-1.5 rounded-full border-2 border-[#111114] font-extrabold transition ${
              !category ? "bg-[#C8FA2E] shadow-[2px_2px_0_#111114]" : "bg-white hover:bg-[#EFFFAD]"
            }`}
          >
            All categories
          </Link>
          {categoryEntries.map(([slug, count]) => (
            <Link
              key={slug}
              href={buildUrl({ category: slug })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-[#111114] font-bold transition ${
                category === slug ? "bg-[#111114] text-[#C8FA2E] shadow-[2px_2px_0_#C8FA2E]" : "bg-white text-[#111114] hover:bg-[#F4F6EE]"
              }`}
            >
              <span>{categoryLabel(slug)}</span>
              <span className="font-mono-code text-[10px] tabular-nums opacity-75">{count}</span>
            </Link>
          ))}
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="comic-card p-12 text-center space-y-4 bg-white">
          <p className="text-base text-[#111114] font-extrabold">No skills match the active filters.</p>
          <Link href="/search" className="inline-flex items-center gap-1.5 px-5 py-2.5 comic-btn-lime text-xs">
            Clear all filters
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.items.map((skill) => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="comic-card-sm px-5 py-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs font-mono-code font-bold tabular-nums text-[#111114]">
          <span>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({data.total.toLocaleString()} total)
          </span>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link href={buildUrl({ page: String(page - 1) })} className="comic-btn-white px-4 py-1.5">
                ← Previous
              </Link>
            )}
            {page < totalPages && (
              <Link href={buildUrl({ page: String(page + 1) })} className="comic-btn-lime px-4 py-1.5">
                Next →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

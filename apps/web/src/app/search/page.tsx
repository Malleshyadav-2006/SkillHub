import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { getStats, searchSkills } from "@/lib/server-api";
import { categoryLabel } from "@/lib/categories";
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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Explore registry</h1>
          <p className="text-sm text-[#7f8ca0] mt-1">
            Filter indexed skills and MCP servers by safety grade, category, kind, and popularity.
          </p>
        </div>
        <div className="text-xs font-mono-code tabular-nums text-[#8b98ae]">
          Showing <span className="text-white font-semibold">{data.items.length}</span> of{" "}
          <span className="text-white font-semibold">{data.total.toLocaleString()}</span> result(s)
        </div>
      </div>

      <SearchBox initialQuery={q} compact />

      {/* Primary Filter Bar */}
      <div className="surface-card p-3.5 sm:p-4 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-[#7f8ca0] mr-0.5">Kind</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[#090d14] border border-[#1d2534]">
            {[
              { v: "", l: "All" },
              { v: "skill", l: "Skills" },
              { v: "mcp_server", l: "MCP" },
            ].map((opt) => (
              <Link
                key={opt.l}
                href={buildUrl({ kind: opt.v })}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  kind === opt.v ? "bg-[#1a2436] text-white" : "text-[#8b98ae] hover:text-white"
                }`}
              >
                {opt.l}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[#7f8ca0] mr-0.5">Safety</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[#090d14] border border-[#1d2534]">
            {[
              { v: "", l: "Any" },
              { v: "green", l: "Green" },
              { v: "yellow", l: "Yellow+" },
            ].map((opt) => (
              <Link
                key={opt.l}
                href={buildUrl({ min_safety: opt.v })}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  min_safety === opt.v
                    ? opt.v === "green"
                      ? "bg-emerald-500/20 text-emerald-200"
                      : "bg-[#1a2436] text-white"
                    : "text-[#8b98ae] hover:text-white"
                }`}
              >
                {opt.l}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[#7f8ca0] mr-0.5">Sort</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[#090d14] border border-[#1d2534] flex-wrap">
            {[
              { v: "safety", l: "Safest" },
              { v: "stars", l: "Stars" },
              { v: "performance", l: "Perf" },
              { v: "flagged", l: "Flagged" },
            ].map((opt) => (
              <Link
                key={opt.v}
                href={buildUrl({ sort: opt.v })}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  sort === opt.v ? "bg-[#1a2436] text-white" : "text-[#8b98ae] hover:text-white"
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
            className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#243043] text-[#9aa7bc] hover:text-white hover:border-sky-400/40 transition"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </Link>
        )}
      </div>

      {/* Category Chips */}
      {categoryEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Link
            href={buildUrl({ category: "" })}
            className={`px-3 py-1.5 rounded-full border font-medium transition ${
              !category
                ? "bg-sky-400/15 border-sky-400/45 text-sky-200"
                : "bg-[#0d1118] border-[#1f293b] text-[#8b98ae] hover:text-white hover:border-[#324056]"
            }`}
          >
            All categories
          </Link>
          {categoryEntries.map(([slug, count]) => (
            <Link
              key={slug}
              href={buildUrl({ category: slug })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-medium transition ${
                category === slug
                  ? "bg-sky-400/15 border-sky-400/45 text-sky-200"
                  : "bg-[#0d1118] border-[#1f293b] text-[#8b98ae] hover:text-white hover:border-[#324056]"
              }`}
            >
              <span>{categoryLabel(slug)}</span>
              <span className="font-mono-code text-[10px] tabular-nums opacity-70">{count}</span>
            </Link>
          ))}
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="surface-card p-12 text-center space-y-3">
          <p className="text-sm text-[#c8d2e2] font-medium">No skills match the active filters.</p>
          <Link
            href="/search"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-400 text-[#04111b] text-xs font-semibold"
          >
            Clear all filters
          </Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.items.map((skill) => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-mono-code tabular-nums text-[#8b98ae]">
          <span>
            Page <strong className="text-white">{page}</strong> of <strong className="text-white">{totalPages}</strong> (
            {data.total.toLocaleString()} total)
          </span>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={buildUrl({ page: String(page - 1) })}
                className="px-3.5 py-1.5 rounded-lg bg-[#121926] border border-[#253145] hover:border-sky-400/50 text-white transition"
              >
                ← Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildUrl({ page: String(page + 1) })}
                className="px-3.5 py-1.5 rounded-lg bg-[#121926] border border-[#253145] hover:border-sky-400/50 text-white transition"
              >
                Next →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

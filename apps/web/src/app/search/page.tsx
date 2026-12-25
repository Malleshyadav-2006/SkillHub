import Link from "next/link";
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

  const buildUrl = (overrides: Record<string, string>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string> = { q, kind, min_safety, category, area, license, sort, page: "1", ...overrides };
    Object.entries(merged).forEach(([k, v]) => {
      if (v && !(k === "page" && v === "1")) next.set(k, v);
    });
    return `/search?${next.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-white">Explore registry</h1>
        <p className="text-sm text-[#8b95a7]">
          Filter indexed skills and MCP servers by safety grade, task area, kind, and license.
        </p>
      </div>

      <SearchBox initialQuery={q} compact />

      <div className="surface-card p-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-[#8b95a7]">Kind:</span>
          {[
            { v: "", l: "All" },
            { v: "skill", l: "Skills" },
            { v: "mcp_server", l: "MCP" },
          ].map((opt) => (
            <Link
              key={opt.l}
              href={buildUrl({ kind: opt.v })}
              className={`px-2 py-1 rounded border transition ${
                kind === opt.v ? "bg-sky-500/15 border-sky-400/40 text-sky-200" : "border-[#232a36] text-[#9aa5b6] hover:text-white"
              }`}
            >
              {opt.l}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[#8b95a7]">Max risk:</span>
          {[
            { v: "", l: "Any" },
            { v: "green", l: "Green only" },
            { v: "yellow", l: "Yellow+" },
          ].map((opt) => (
            <Link
              key={opt.l}
              href={buildUrl({ min_safety: opt.v })}
              className={`px-2 py-1 rounded border transition ${
                min_safety === opt.v ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200" : "border-[#232a36] text-[#9aa5b6] hover:text-white"
              }`}
            >
              {opt.l}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[#8b95a7]">Sort:</span>
          {[
            { v: "safety", l: "Safest" },
            { v: "performance", l: "Performance" },
            { v: "stars", l: "Stars" },
            { v: "flagged", l: "Flagged" },
          ].map((opt) => (
            <Link
              key={opt.v}
              href={buildUrl({ sort: opt.v })}
              className={`px-2 py-1 rounded border transition ${
                sort === opt.v ? "bg-[#202736] border-[#3d4a61] text-white" : "border-[#232a36] text-[#9aa5b6] hover:text-white"
              }`}
            >
              {opt.l}
            </Link>
          ))}
        </div>

        <span className="ml-auto font-mono-code text-[#8b95a7]">{data.total} result(s)</span>
      </div>

      {categoryEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Link
            href={buildUrl({ category: "" })}
            className={`px-2.5 py-1 rounded-lg border transition ${
              !category
                ? "bg-sky-500/15 border-sky-400/40 text-sky-200"
                : "bg-[#11151d] border-[#232a36] text-[#9aa5b6] hover:text-white"
            }`}
          >
            All categories
          </Link>
          {categoryEntries.map(([slug, count]) => (
            <Link
              key={slug}
              href={buildUrl({ category: slug })}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition ${
                category === slug
                  ? "bg-sky-500/15 border-sky-400/40 text-sky-200"
                  : "bg-[#11151d] border-[#232a36] text-[#9aa5b6] hover:text-white"
              }`}
            >
              <span>{categoryLabel(slug)}</span>
              <span className="font-mono-code text-[10px] opacity-75">{count}</span>
            </Link>
          ))}
        </div>
      )}

      {data.items.length === 0 ? (
        <div className="surface-card p-10 text-center text-sm text-[#8b95a7]">
          No skills match the active filters.{" "}
          <Link href="/search" className="text-sky-400 hover:underline">
            Clear filters
          </Link>
          .
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.items.map((skill) => (
            <SkillCard key={skill.id} skill={skill} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs font-mono-code text-[#9aa5b6]">
          <span>
            Page {page} of {totalPages} ({data.total} total)
          </span>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Link
                href={buildUrl({ page: String(page - 1) })}
                className="px-3 py-1.5 rounded-lg bg-[#11151d] border border-[#232a36] hover:border-sky-400/50 text-white transition"
              >
                ← Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildUrl({ page: String(page + 1) })}
                className="px-3 py-1.5 rounded-lg bg-[#11151d] border border-[#232a36] hover:border-sky-400/50 text-white transition"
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

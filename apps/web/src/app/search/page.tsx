import Link from "next/link";
import { searchSkills } from "@/lib/server-api";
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
  const area = pick("area");
  const license = pick("license");
  const sort = pick("sort") || "safety";

  const data = await searchSkills({ q, kind, min_safety, area, license, sort, limit: 48 }).catch(() => ({
    items: [],
    total: 0,
  }));

  const buildUrl = (overrides: Record<string, string>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string> = { q, kind, min_safety, area, license, sort, ...overrides };
    Object.entries(merged).forEach(([k, v]) => {
      if (v) next.set(k, v);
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
    </div>
  );
}

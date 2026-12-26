import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ARTWORK } from "@/lib/artwork";
import { categoryLabel } from "@/lib/categories";
import { getStats } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const stats = await getStats().catch(() => null);
  if (!stats) {
    return (
      <div className="comic-card-sm bg-[#FFD1DA] p-6 text-sm font-bold text-[#111114]">
        Unable to load registry stats from the API.
      </div>
    );
  }

  const total = Math.max(1, stats.total_skills);
  const greenPct = Math.round((stats.grades.green / total) * 100);
  const yellowPct = Math.round((stats.grades.yellow / total) * 100);
  const redPct = Math.max(0, 100 - greenPct - yellowPct);
  const findingCategories = Object.entries(stats.findings_by_category).sort((a, b) => b[1] - a[1]);
  const repoCategories = Object.entries(stats.categories ?? {}).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...repoCategories.map(([, c]) => c));

  const PASTEL_BARS = ["bg-[#C8FA2E]", "bg-[#A9DCFF]", "bg-[#FFC6E3]", "bg-[#D6C8FF]", "bg-[#FFF099]", "bg-[#AAF3CA]"];

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="comic-card lime-hero-surface p-6 sm:p-8 grid md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-8 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border-2 border-[#111114] text-[11px] font-mono-code font-extrabold">
            Backend: {stats.backend} · Ruleset v1.1
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111114] leading-tight">
            We scanned <span className="marker-white tabular-nums">{stats.total_skills.toLocaleString()}</span> skills &amp; MCP servers —{" "}
            <span className="tabular-nums underline decoration-4 underline-offset-4">{stats.flagged_pct}%</span> triggered safety flags.
          </h1>
          <p className="text-sm font-medium text-[#1b1e24]">
            Automated static-rule signals computed per exact commit SHA.{" "}
            <Link href="/methodology" className="font-extrabold underline decoration-2 underline-offset-4 inline-flex items-center gap-1">
              Read methodology &amp; limits <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </Link>
          </p>
        </div>
        <div className="md:col-span-4">
          <div className="art-frame aspect-[4/3] bg-[#FFF099] shadow-[4px_4px_0_#111114]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ARTWORK.data.src} alt={ARTWORK.data.alt} className="w-full h-full object-cover" />
          </div>
        </div>
      </div>

      {/* Stacked + Detailed Grade Distribution */}
      <div className="comic-card p-6 space-y-6 bg-white">
        <div className="space-y-2.5">
          <h2 className="text-lg font-extrabold text-[#111114]">Safety grade distribution</h2>
          <div className="h-5 w-full rounded-full overflow-hidden flex border-2 border-[#111114] bg-white">
            <div className="bg-[#C8FA2E] border-r-2 border-[#111114]" style={{ width: `${greenPct}%` }} />
            <div className="bg-[#FFE14D] border-r-2 border-[#111114]" style={{ width: `${yellowPct}%` }} />
            <div className="bg-[#FF6B86]" style={{ width: `${redPct}%` }} />
          </div>
        </div>

        <div className="space-y-4">
          {[
            { label: "Green — no critical/high findings, score ≥ 80", count: stats.grades.green, pct: greenPct, color: "bg-[#C8FA2E]" },
            { label: "Yellow — score 50–79 or high finding", count: stats.grades.yellow, pct: yellowPct, color: "bg-[#FFE14D]" },
            { label: "Red — critical finding or score < 50", count: stats.grades.red, pct: redPct, color: "bg-[#FF6B86]" },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-[#111114]">
                <span>{row.label}</span>
                <span className="font-mono-code tabular-nums">
                  {row.count.toLocaleString()} ({row.pct}%)
                </span>
              </div>
              <div className="h-3.5 rounded-full bg-[#F4F6EE] border-2 border-[#111114] overflow-hidden">
                <div className={`h-full border-r-2 border-[#111114] ${row.color}`} style={{ width: `${row.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Category Coverage */}
      {repoCategories.length > 0 && (
        <div className="comic-card p-6 space-y-4 bg-white">
          <h2 className="text-lg font-extrabold text-[#111114]">Catalog coverage by category</h2>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-3.5">
            {repoCategories.map(([slug, count], idx) => (
              <Link key={slug} href={`/search?category=${encodeURIComponent(slug)}`} className="group space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-[#111114]">
                  <span className="group-hover:underline decoration-2 decoration-[#C8FA2E] underline-offset-4">
                    {categoryLabel(slug)}
                  </span>
                  <span className="font-mono-code tabular-nums">{count}</span>
                </div>
                <div className="h-3 rounded-full bg-[#F4F6EE] border-2 border-[#111114] overflow-hidden">
                  <div
                    className={`h-full border-r-2 border-[#111114] ${PASTEL_BARS[idx % PASTEL_BARS.length]}`}
                    style={{ width: `${Math.round((count / maxCat) * 100)}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        <div className="comic-card p-6 space-y-3 bg-white">
          <h2 className="text-base font-extrabold text-[#111114]">Flagged repos by finding category</h2>
          {findingCategories.length === 0 ? (
            <p className="text-xs font-medium text-[#585d6b]">No category breakdown recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs font-bold">
              {findingCategories.map(([cat, count]) => (
                <li key={cat} className="flex items-center justify-between border-b border-[#111114]/15 pb-2 last:border-0">
                  <span className="font-mono-code bg-[#F4F6EE] px-2 py-0.5 rounded border border-[#111114]/30 text-[#111114]">
                    {cat}
                  </span>
                  <span className="font-mono-code tabular-nums text-[#111114]">{count} repo(s)</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="comic-card p-6 space-y-3 bg-white">
          <h2 className="text-base font-extrabold text-[#111114]">Queue &amp; moderation health</h2>
          <ul className="space-y-2 text-xs font-mono-code font-bold tabular-nums">
            {["queued", "running", "done", "dead"].map((state) => (
              <li key={state} className="flex items-center justify-between border-b border-[#111114]/15 pb-2 last:border-0">
                <span className="text-[#585d6b]">{state}</span>
                <span
                  className={`px-2 py-0.5 rounded-full border border-[#111114] ${
                    state === "dead" && (stats.queue[state] || 0) > 0 ? "bg-[#FF6B86]" : "bg-[#EFFFAD]"
                  }`}
                >
                  {stats.queue[state] || 0}
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between pt-1">
              <span className="text-[#585d6b]">open takedowns</span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFE14D] border border-[#111114]">{stats.open_takedowns}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

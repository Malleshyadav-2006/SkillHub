import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getStats } from "@/lib/server-api";
import { categoryLabel } from "@/lib/categories";

export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const stats = await getStats().catch(() => null);
  if (!stats) {
    return <div className="surface-card p-6 text-sm text-amber-200">Unable to load registry stats from the API.</div>;
  }

  const total = Math.max(1, stats.total_skills);
  const greenPct = Math.round((stats.grades.green / total) * 100);
  const yellowPct = Math.round((stats.grades.yellow / total) * 100);
  const redPct = Math.max(0, 100 - greenPct - yellowPct);
  const findingCategories = Object.entries(stats.findings_by_category).sort((a, b) => b[1] - a[1]);
  const repoCategories = Object.entries(stats.categories ?? {}).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...repoCategories.map(([, c]) => c));

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="space-y-2 max-w-3xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#101622] border border-[#222d40] text-[11px] font-mono-code text-[#9aa7bc]">
          Backend: <span className="text-sky-300">{stats.backend}</span> · Ruleset v1.1
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
          We scanned <span className="text-sky-300 tabular-nums">{stats.total_skills.toLocaleString()}</span> skills &amp; MCP servers —{" "}
          <span className="text-amber-300 tabular-nums">{stats.flagged_pct}%</span> triggered safety flags.
        </h1>
        <p className="text-sm text-[#7f8ca0]">
          Automated static-rule signals computed per exact commit SHA.{" "}
          <Link href="/methodology" className="text-sky-400 hover:underline inline-flex items-center gap-1">
            Read methodology &amp; limits <ArrowRight className="h-3 w-3" />
          </Link>
        </p>
      </div>

      {/* Stacked + Detailed Grade Distribution */}
      <div className="surface-card p-6 space-y-6">
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-white">Safety grade distribution</h2>
          <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#161d2b] border border-[#1f293b]">
            <div className="bg-emerald-400" style={{ width: `${greenPct}%` }} />
            <div className="bg-amber-400" style={{ width: `${yellowPct}%` }} />
            <div className="bg-rose-500" style={{ width: `${redPct}%` }} />
          </div>
        </div>

        <div className="space-y-4">
          {[
            { label: "Green — no critical/high findings, score ≥ 80", count: stats.grades.green, pct: greenPct, color: "bg-emerald-400" },
            { label: "Yellow — score 50–79 or high finding", count: stats.grades.yellow, pct: yellowPct, color: "bg-amber-400" },
            { label: "Red — critical finding or score < 50", count: stats.grades.red, pct: redPct, color: "bg-rose-500" },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#c8d2e2]">{row.label}</span>
                <span className="font-mono-code tabular-nums text-[#9aa7bc]">
                  <strong className="text-white">{row.count.toLocaleString()}</strong> ({row.pct}%)
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#131a27] overflow-hidden">
                <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Category Coverage */}
      {repoCategories.length > 0 && (
        <div className="surface-card p-6 space-y-4">
          <h2 className="text-sm font-semibold text-white">Catalog coverage by category</h2>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-3">
            {repoCategories.map(([slug, count]) => (
              <Link key={slug} href={`/search?category=${encodeURIComponent(slug)}`} className="group space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#c8d2e2] group-hover:text-sky-300 transition">{categoryLabel(slug)}</span>
                  <span className="font-mono-code tabular-nums text-[#7f8ca0]">{count}</span>
                </div>
                <div className="h-2 rounded-full bg-[#131a27] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
                    style={{ width: `${Math.round((count / maxCat) * 100)}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="surface-card p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Flagged repos by finding category</h2>
          {findingCategories.length === 0 ? (
            <p className="text-xs text-[#7f8ca0]">No category breakdown recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {findingCategories.map(([cat, count]) => (
                <li key={cat} className="flex items-center justify-between border-b border-[#192130] pb-2 last:border-0">
                  <span className="font-mono-code text-sky-300">{cat}</span>
                  <span className="font-mono-code tabular-nums text-white">{count} repo(s)</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="surface-card p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Queue &amp; moderation health</h2>
          <ul className="space-y-2 text-xs font-mono-code tabular-nums">
            {["queued", "running", "done", "dead"].map((state) => (
              <li key={state} className="flex items-center justify-between border-b border-[#192130] pb-2 last:border-0">
                <span className="text-[#7f8ca0]">{state}</span>
                <span className={state === "dead" && (stats.queue[state] || 0) > 0 ? "text-rose-300" : "text-white"}>
                  {stats.queue[state] || 0}
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between pt-1">
              <span className="text-[#7f8ca0]">open takedowns</span>
              <span className="text-amber-300">{stats.open_takedowns}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

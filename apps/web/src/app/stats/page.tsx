import Link from "next/link";
import { getStats } from "@/lib/server-api";

export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const stats = await getStats().catch(() => null);
  if (!stats) {
    return <div className="surface-card p-6 text-sm text-amber-200">Unable to load registry stats from the API.</div>;
  }

  const total = Math.max(1, stats.total_skills);
  const categories = Object.entries(stats.findings_by_category).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      <div className="space-y-2 max-w-2xl">
        <h1 className="text-3xl font-bold text-white">
          We scanned <span className="text-sky-400">{stats.total_skills}</span> skills &amp; MCP servers —{" "}
          <span className="text-amber-300">{stats.flagged_pct}%</span> triggered safety flags.
        </h1>
        <p className="text-sm text-[#8b95a7]">
          Automated static-rule signals computed per exact commit SHA. Active backend:{" "}
          <code className="font-mono-code text-sky-300">{stats.backend}</code>.{" "}
          <Link href="/methodology" className="text-sky-400 hover:underline">
            Read methodology &amp; limits →
          </Link>
        </p>
      </div>

      <div className="surface-card p-6 space-y-5">
        <h2 className="text-sm font-semibold text-white">Safety grade distribution</h2>
        {[
          { label: "Green (no critical/high findings, score ≥ 80)", count: stats.grades.green, color: "bg-emerald-400" },
          { label: "Yellow (score 50–79 or high finding)", count: stats.grades.yellow, color: "bg-amber-400" },
          { label: "Red (critical finding or score < 50)", count: stats.grades.red, color: "bg-red-400" },
        ].map((row) => {
          const pct = Math.round((row.count / total) * 100);
          return (
            <div key={row.label} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#c8d0dc]">{row.label}</span>
                <span className="font-mono-code text-[#9aa5b6]">
                  {row.count} ({pct}%)
                </span>
              </div>
              <div className="h-3 rounded-full bg-[#171c26] overflow-hidden">
                <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="surface-card p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Findings by category</h2>
          {categories.length === 0 ? (
            <p className="text-xs text-[#8b95a7]">No category breakdown recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {categories.map(([cat, count]) => (
                <li key={cat} className="flex items-center justify-between border-b border-[#1d232e] pb-1.5 last:border-0">
                  <span className="font-mono-code text-sky-300">{cat}</span>
                  <span className="font-mono-code text-white">{count} item(s)</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="surface-card p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Queue &amp; operations health</h2>
          <ul className="space-y-2 text-xs font-mono-code">
            {["queued", "running", "done", "dead"].map((state) => (
              <li key={state} className="flex items-center justify-between border-b border-[#1d232e] pb-1.5 last:border-0">
                <span className="text-[#8b95a7]">{state}</span>
                <span className={state === "dead" && (stats.queue[state] || 0) > 0 ? "text-red-300" : "text-white"}>
                  {stats.queue[state] || 0}
                </span>
              </li>
            ))}
            <li className="flex items-center justify-between pt-1">
              <span className="text-[#8b95a7]">open takedowns</span>
              <span className="text-amber-300">{stats.open_takedowns}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

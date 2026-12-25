import Link from "next/link";
import { AlertTriangle, ArrowRight, ShieldCheck, Terminal } from "lucide-react";
import type { RegistryStats, SkillCardData } from "@/lib/types";
import { getStats, searchSkills } from "@/lib/server-api";
import { categoryLabel } from "@/lib/categories";
import { SearchBox } from "@/components/SearchBox";
import { SkillCard } from "@/components/SkillCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let stats: RegistryStats | null = null;
  let safeItems: SkillCardData[] = [];
  let flaggedItems: SkillCardData[] = [];
  let apiError: string | null = null;

  try {
    const [s, safe, flagged] = await Promise.all([
      getStats(),
      searchSkills({ min_safety: "green", sort: "performance", limit: 6 }),
      searchSkills({ sort: "flagged", limit: 3 }),
    ]);
    stats = s;
    safeItems = safe.items;
    flaggedItems = flagged.items.filter((i) => i.version?.safety_grade === "red" || i.version?.safety_grade === "yellow");
  } catch (err) {
    apiError = err instanceof Error ? err.message : "Could not reach SkillHub API";
  }

  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="pt-4 sm:pt-8 space-y-6 max-w-3xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/25 text-sky-300 text-xs font-mono-code">
          <ShieldCheck className="h-3.5 w-3.5" />
          Pinned-SHA safety scanning &amp; baseline-lift benchmarks
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12]">
          Know if an AI agent skill is safe <span className="text-sky-400">before</span> you install it.
        </h1>
        <p className="text-base sm:text-lg text-[#9aa5b6] max-w-2xl">
          SkillHub crawls skills and MCP servers, scans every commit SHA statically without executing untrusted code,
          measures real task lift against a no-skill baseline, and pins installs with SHA-256 tree hashes.
        </p>
        <SearchBox />
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#8b95a7] font-mono-code">
          <span>Try:</span>
          {["tables", "csv", "json", "pdf"].map((term) => (
            <Link
              key={term}
              href={`/search?q=${encodeURIComponent(term)}`}
              className="px-2 py-0.5 rounded bg-[#11151d] border border-[#232a36] hover:border-sky-400/50 text-[#c8d0dc] transition"
            >
              {term}
            </Link>
          ))}
        </div>
      </section>

      {apiError && (
        <div className="surface-card border-amber-500/40 bg-amber-500/5 p-4 text-sm text-amber-200">
          API unreachable ({apiError}). Start FastAPI with{" "}
          <code className="font-mono-code text-white">uvicorn apps.api.app.main:app --reload</code> and refresh.
        </div>
      )}

      {/* Live Stats Strip */}
      {stats && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Indexed items", value: stats.total_skills, sub: `${stats.kinds.skill} skills · ${stats.kinds.mcp_server} MCP` },
            { label: "Green grade", value: stats.grades.green, sub: "No high/critical findings", tone: "text-emerald-300" },
            { label: "Flagged", value: `${stats.flagged_pct}%`, sub: `${stats.flagged_count} yellow or red`, tone: "text-amber-300" },
            { label: "Red grade", value: stats.grades.red, sub: "Blocked by CLI & MCP", tone: "text-red-300" },
          ].map((stat) => (
            <div key={stat.label} className="surface-card p-4">
              <div className="text-xs text-[#8b95a7]">{stat.label}</div>
              <div className={`text-2xl font-bold font-mono-code mt-1 ${stat.tone || "text-white"}`}>{stat.value}</div>
              <div className="text-[11px] text-[#7c8799] mt-0.5">{stat.sub}</div>
            </div>
          ))}
        </section>
      )}

      {/* Browse by Category */}
      {stats?.categories && Object.keys(stats.categories).length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Browse by category</h2>
            <Link href="/search" className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">
              All filters <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(stats.categories)
              .sort((a, b) => b[1] - a[1])
              .map(([slug, count]) => (
                <Link
                  key={slug}
                  href={`/search?category=${encodeURIComponent(slug)}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#11151d] border border-[#232a36] hover:border-sky-400/50 text-xs text-[#dce4f0] transition"
                >
                  <span>{categoryLabel(slug)}</span>
                  <span className="font-mono-code text-[11px] text-[#8b95a7]">{count}</span>
                </Link>
              ))}
          </div>
        </section>
      )}

      {/* Top Safe Skills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Top safe skills &amp; MCP servers</h2>
            <p className="text-xs text-[#8b95a7]">Green-grade versions ranked by evaluated performance.</p>
          </div>
          <Link href="/search?min_safety=green" className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">
            Browse all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid md:grid-cols-3 gap-4">
          {safeItems.map((item) => (
            <SkillCard key={item.id} skill={item} />
          ))}
        </div>
      </section>

      {/* Recently Flagged */}
      {flaggedItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4.5 w-4.5 text-red-400" />
              <div>
                <h2 className="text-lg font-semibold text-white">Recently flagged versions</h2>
                <p className="text-xs text-[#8b95a7]">Automated static-rule signals — review evidence before trusting.</p>
              </div>
            </div>
            <Link href="/search?sort=flagged" className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1">
              View flagged <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {flaggedItems.map((item) => (
              <SkillCard key={item.id} skill={item} />
            ))}
          </div>
        </section>
      )}

      {/* CLI & MCP Quickstart */}
      <section className="grid md:grid-cols-2 gap-4">
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Terminal className="h-4 w-4 text-sky-400" /> Pinned CLI install
          </div>
          <pre className="text-xs font-mono-code bg-[#090b0f] border border-[#232a36] rounded-lg p-3.5 text-sky-200 overflow-x-auto">{`skillhub search "csv analysis"
skillhub info csv-stats-helper
skillhub install csv-stats-helper   # pins SHA + verifies tree_hash
skillhub audit                      # checks installed versions`}</pre>
        </div>
        <div className="surface-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Hosted Remote MCP (one URL, zero install)
          </div>
          <pre className="text-xs font-mono-code bg-[#090b0f] border border-[#232a36] rounded-lg p-3.5 text-emerald-200 overflow-x-auto">{`POST https://skillhub-api.malleshyadav49712.workers.dev/mcp

tools:
  list_categories()
  search_skills(query, category?, min_safety?)
  recommend_skills(task_description)  # never recommends red
  get_skill_report(id)
  install_plan(id)                    # requires user approval`}</pre>
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Clock,
  Database,
  FileText,
  GitBranch,
  Globe,
  Layers,
  LayoutTemplate,
  Palette,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  TestTube2,
  Wallet,
  Cloud,
  MessageSquare,
} from "lucide-react";
import type { RegistryStats, SkillCardData } from "@/lib/types";
import { getStats, searchSkills } from "@/lib/server-api";
import { categoryLabel } from "@/lib/categories";
import { SearchBox } from "@/components/SearchBox";
import { SkillCard } from "@/components/SkillCard";

export const dynamic = "force-dynamic";

const CAT_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  "pdf-docs": FileText,
  "data-sql": Database,
  "browser-scraping": Globe,
  "git-github": GitBranch,
  "frontend-ui": LayoutTemplate,
  "testing-qa": TestTube2,
  "security-audit": ShieldAlert,
  "devops-cloud": Cloud,
  "search-rag": Search,
  "comms-productivity": MessageSquare,
  "finance-payments": Wallet,
  "design-media": Palette,
  general: Layers,
};

export default async function HomePage() {
  let stats: RegistryStats | null = null;
  let safeItems: SkillCardData[] = [];
  let flaggedItems: SkillCardData[] = [];
  let apiError: string | null = null;

  try {
    const [s, safe, flagged] = await Promise.all([
      getStats(),
      searchSkills({ min_safety: "green", sort: "stars", limit: 6 }),
      searchSkills({ sort: "flagged", limit: 3 }),
    ]);
    stats = s;
    safeItems = safe.items;
    flaggedItems = flagged.items.filter(
      (i) => i.version?.safety_grade === "red" || i.version?.safety_grade === "yellow",
    );
  } catch (err) {
    apiError = err instanceof Error ? err.message : "Could not reach SkillHub API";
  }

  const total = Math.max(1, stats?.total_skills ?? 1);
  const greenPct = stats ? Math.round((stats.grades.green / total) * 100) : 0;
  const yellowPct = stats ? Math.round((stats.grades.yellow / total) * 100) : 0;
  const redPct = stats ? Math.max(0, 100 - greenPct - yellowPct) : 0;

  return (
    <div className="space-y-14 sm:space-y-16">
      {/* Hero */}
      <section className="pt-4 sm:pt-10 pb-2 text-center max-w-3xl mx-auto space-y-6 animate-fade-in">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0f1622]/90 border border-sky-400/25 text-xs text-[#c8d8eb] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
          <span className="font-mono-code tabular-nums">
            {stats ? `${stats.total_skills.toLocaleString()} indexed` : "Live registry"} · Ruleset v1.1 · Auto-scanned every 6h
          </span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-[-0.03em] text-white leading-[1.06]">
          Trust AI agent skills{" "}
          <span className="bg-gradient-to-r from-sky-300 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
            before
          </span>{" "}
          you install them.
        </h1>

        <p className="text-base sm:text-lg text-[#95a4ba] max-w-2xl mx-auto leading-relaxed">
          SkillHub crawls skills and MCP servers across GitHub, npm, and the MCP Registry — scanning every commit SHA
          statically without executing untrusted code, explaining each repo safely, and pinning installs by SHA-256 tree hash.
        </p>

        <div className="max-w-2xl mx-auto pt-1">
          <SearchBox />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#7f8ca0]">
          <span className="font-mono-code">Popular:</span>
          {[
            { q: "pdf", label: "PDF" },
            { q: "playwright", label: "Playwright" },
            { q: "postgres", label: "Postgres" },
            { q: "github", label: "GitHub MCP" },
            { q: "memory", label: "Memory" },
          ].map((item) => (
            <Link
              key={item.q}
              href={`/search?q=${encodeURIComponent(item.q)}`}
              className="px-2.5 py-1 rounded-full bg-[#0e141f] border border-[#1f293b] hover:border-sky-400/50 hover:text-white text-[#aebad0] font-medium transition"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </section>

      {apiError && (
        <div className="surface-card border-amber-500/40 bg-amber-500/[0.06] p-4 text-sm text-amber-200">
          API unreachable ({apiError}). Please refresh or check{" "}
          <code className="font-mono-code text-white">skillhub-api</code> health.
        </div>
      )}

      {/* Telemetry Strip + Safety Distribution Bar */}
      {stats && (
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              {
                label: "Indexed repositories",
                value: stats.total_skills.toLocaleString(),
                sub: `${stats.kinds.skill} skills · ${stats.kinds.mcp_server} MCP`,
                tone: "text-white",
              },
              {
                label: "Green grade",
                value: stats.grades.green.toLocaleString(),
                sub: `${greenPct}% — low static risk`,
                tone: "text-emerald-300",
              },
              {
                label: "Yellow grade",
                value: stats.grades.yellow.toLocaleString(),
                sub: `${yellowPct}% — review findings`,
                tone: "text-amber-300",
              },
              {
                label: "Red flagged",
                value: stats.grades.red.toLocaleString(),
                sub: `${redPct}% — blocked by CLI & MCP`,
                tone: "text-rose-300",
              },
            ].map((stat) => (
              <div key={stat.label} className="space-y-1">
                <div className="text-xs text-[#7f8ca0]">{stat.label}</div>
                <div className={`text-2xl sm:text-3xl font-bold font-mono-code tabular-nums tracking-tight ${stat.tone}`}>
                  {stat.value}
                </div>
                <div className="text-[11px] text-[#6d7c92] tabular-nums">{stat.sub}</div>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#161d2b] border border-[#1f293b]">
              <div className="bg-emerald-400 transition-all" style={{ width: `${greenPct}%` }} title={`Green: ${greenPct}%`} />
              <div className="bg-amber-400 transition-all" style={{ width: `${yellowPct}%` }} title={`Yellow: ${yellowPct}%`} />
              <div className="bg-rose-500 transition-all" style={{ width: `${redPct}%` }} title={`Red: ${redPct}%`} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7f8ca0]">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" /> Safe ({greenPct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> Caution ({yellowPct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-500" /> Flagged ({redPct}%)
                </span>
              </div>
              <Link href="/stats" className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 font-medium">
                View full report <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Browse by Category */}
      {stats?.categories && Object.keys(stats.categories).length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white">Browse by category</h2>
              <p className="text-xs text-[#7f8ca0] mt-0.5">
                Auto-classified from repository metadata, manifests, and declared tools.
              </p>
            </div>
            <Link href="/search" className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 shrink-0">
              All filters <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {Object.entries(stats.categories)
              .sort((a, b) => b[1] - a[1])
              .map(([slug, count]) => {
                const Icon = CAT_ICON[slug] || Layers;
                return (
                  <Link
                    key={slug}
                    href={`/search?category=${encodeURIComponent(slug)}`}
                    className="group surface-card surface-card-hover px-3.5 py-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-7.5 w-7.5 rounded-lg bg-[#121926] border border-[#222d40] group-hover:border-sky-400/40 group-hover:text-sky-300 text-[#8b98ae] flex items-center justify-center shrink-0 transition">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-medium text-[#dce4f0] group-hover:text-white truncate transition">
                        {categoryLabel(slug)}
                      </span>
                    </div>
                    <span className="font-mono-code text-[11px] tabular-nums text-[#7f8ca0] group-hover:text-sky-300 shrink-0 transition">
                      {count}
                    </span>
                  </Link>
                );
              })}
          </div>
        </section>
      )}

      {/* Top Safe Skills */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <h2 className="text-xl font-bold tracking-tight text-white">Top safe skills &amp; MCP servers</h2>
            </div>
            <p className="text-xs text-[#7f8ca0] mt-0.5">
              Green-grade versions ranked by GitHub stars with zero high/critical static findings.
            </p>
          </div>
          <Link
            href="/search?min_safety=green&sort=stars"
            className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 shrink-0"
          >
            Browse safe <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {safeItems.map((item) => (
            <SkillCard key={item.id} skill={item} />
          ))}
        </div>
      </section>

      {/* Recently Flagged */}
      {flaggedItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-400" />
                <h2 className="text-xl font-bold tracking-tight text-white">Flagged for review</h2>
              </div>
              <p className="text-xs text-[#7f8ca0] mt-0.5">
                Automated static-rule signals — inspect redacted evidence and author replies before trusting.
              </p>
            </div>
            <Link
              href="/search?sort=flagged"
              className="text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 shrink-0"
            >
              View flagged <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {flaggedItems.map((item) => (
              <SkillCard key={item.id} skill={item} />
            ))}
          </div>
        </section>
      )}

      {/* Developer & Agent Integration */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">Built for developers &amp; coding agents</h2>
          <p className="text-xs text-[#7f8ca0] mt-0.5">
            Verify by hand, enforce pinned installs in your terminal, or connect any AI coding tool via one MCP URL.
          </p>
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="surface-card p-5 space-y-3 flex flex-col">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <div className="h-8 w-8 rounded-lg bg-sky-500/12 border border-sky-400/30 flex items-center justify-center text-sky-300">
                <Terminal className="h-4 w-4" />
              </div>
              Pinned CLI install
            </div>
            <pre className="text-[11px] font-mono-code bg-[#070a0f] border border-[#1d2534] rounded-xl p-3.5 text-sky-200 overflow-x-auto leading-relaxed mt-auto">{`skillhub search "postgres"
skillhub info csv-stats-helper
skillhub install csv-stats-helper
skillhub audit  # checks lockfile`}</pre>
          </div>

          <div className="surface-card p-5 space-y-3 flex flex-col">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <div className="h-8 w-8 rounded-lg bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
                <Bot className="h-4 w-4" />
              </div>
              Hosted Remote MCP
            </div>
            <pre className="text-[11px] font-mono-code bg-[#070a0f] border border-[#1d2534] rounded-xl p-3.5 text-emerald-200 overflow-x-auto leading-relaxed mt-auto">{`POST https://skillhub-api
  .malleshyadav49712.workers.dev/mcp

list_categories · search_skills
recommend_skills · install_plan`}</pre>
          </div>

          <div className="surface-card p-5 space-y-3 flex flex-col">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <div className="h-8 w-8 rounded-lg bg-amber-500/12 border border-amber-500/30 flex items-center justify-center text-amber-300">
                <RefreshCw className="h-4 w-4" />
              </div>
              Autonomous Monitoring
            </div>
            <ul className="space-y-2 text-xs text-[#9aa7bc] mt-auto">
              <li className="flex items-start gap-2">
                <Clock className="h-3.5 w-3.5 text-amber-300 shrink-0 mt-0.5" />
                <span>Crawls GitHub, Awesome Lists, MCP Registry &amp; npm every 6 hours.</span>
              </li>
              <li className="flex items-start gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300 shrink-0 mt-0.5" />
                <span>Auto re-scans on new commits or whenever ruleset versions advance.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

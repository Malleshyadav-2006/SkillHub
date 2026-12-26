import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Clock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Terminal,
} from "lucide-react";
import type { RegistryStats, SkillCardData } from "@/lib/types";
import { ARTWORK, getCategoryArtwork } from "@/lib/artwork";
import { categoryLabel } from "@/lib/categories";
import { getStats, searchSkills } from "@/lib/server-api";
import {
  HeartDoodle,
  SparkleDoodle,
  SquiggleDoodle,
  StarburstDoodle,
  TinyAsterisk,
  VerifiedCheckBadge,
} from "@/components/Doodles";
import { SearchBox } from "@/components/SearchBox";
import { SkillCard } from "@/components/SkillCard";
import { TaskMatcher } from "@/components/TaskMatcher";

export const dynamic = "force-dynamic";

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
  const featured = safeItems[0] || null;

  return (
    <div className="space-y-12 sm:space-y-16">
      {/* SIGNATURE ELECTRIC-LIME POP-COMIC HERO */}
      <section className="lime-hero-surface border-[2.5px] border-[#111114] rounded-[28px] shadow-[7px_7px_0_#111114] p-6 sm:p-10 lg:p-12 relative overflow-hidden animate-fade-in">
        {/* Hand-drawn doodles matching reference style */}
        <StarburstDoodle className="absolute -top-2 left-4 sm:left-8 w-10 h-10 sm:w-12 sm:h-12 pointer-events-none" />
        <HeartDoodle className="hidden md:block absolute top-6 right-8 w-12 h-12 pointer-events-none rotate-12" />
        <SquiggleDoodle className="hidden lg:block absolute bottom-3 left-[47%] w-16 h-14 opacity-75 pointer-events-none" />
        <TinyAsterisk className="hidden lg:block absolute top-1/2 left-5 w-5 h-5 opacity-75 pointer-events-none" />

        <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center relative z-10">
          {/* Left column: Headline, Search, Quick Pills */}
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border-2 border-[#111114] shadow-[3px_3px_0_#111114] text-xs font-mono-code font-bold text-[#111114]">
              <span className="h-2 w-2 rounded-full bg-[#111114] animate-pulse" />
              <span className="tabular-nums">
                {stats ? `${stats.total_skills.toLocaleString()} indexed` : "Live registry"} · Ruleset v1.1 · Auto-scanned 6h
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-normal tracking-[-0.03em] text-[#111114] leading-[1.06]">
              Trust <strong className="font-extrabold">AI Agent</strong>
              <br />
              <strong className="font-extrabold">Skills</strong>, Verified
              <br />
              Before <span className="marker-white font-extrabold">Install</span>
            </h1>

            <p className="text-sm sm:text-[15.5px] font-medium text-[#1b1e24] max-w-xl leading-relaxed">
              SkillHub crawls skills and MCP servers across GitHub, npm, and the MCP Registry — scanning every commit
              statically without running untrusted code, explaining repos safely, and pinning installs by SHA-256.
            </p>

            <div className="max-w-xl pt-1">
              <SearchBox />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#111114]">
              <span className="font-mono-code text-[11px] uppercase mr-0.5">Popular:</span>
              {[
                { q: "pdf", label: "PDF", bg: "bg-[#FFF099]" },
                { q: "playwright", label: "Playwright", bg: "bg-[#FFC6E3]" },
                { q: "postgres", label: "Postgres", bg: "bg-[#A9DCFF]" },
                { q: "github", label: "GitHub MCP", bg: "bg-[#AAF3CA]" },
                { q: "memory", label: "Memory", bg: "bg-[#D6C8FF]" },
              ].map((item) => (
                <Link
                  key={item.q}
                  href={`/search?q=${encodeURIComponent(item.q)}`}
                  className={`${item.bg} px-3 py-1 rounded-full border-2 border-[#111114] shadow-[2px_2px_0_#111114] hover:-translate-y-0.5 transition-transform`}
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/search?min_safety=green&sort=stars"
                className="comic-btn-ink px-5 py-2.5 text-sm inline-flex items-center gap-2"
              >
                Explore safe skills <ArrowRight className="h-4 w-4 stroke-[2.5]" />
              </Link>
              <Link
                href="/submit"
                className="comic-btn-white px-5 py-2.5 text-sm inline-flex items-center gap-2"
              >
                Submit a repo
              </Link>
            </div>
          </div>

          {/* Right column: Fanned Stacked Collectible Card Showcase (homage to reference left screen!) */}
          <div className="lg:col-span-5 flex items-center justify-center pt-4 lg:pt-0">
            <div className="relative w-full max-w-[330px] aspect-[4/4.5] flex items-center justify-center">
              {/* Back-left tilted pink card */}
              <div
                aria-hidden="true"
                className="animate-float-alt absolute inset-x-4 top-5 bottom-8 rounded-[22px] bg-[#FFC6E3] border-[2.5px] border-[#111114] shadow-[4px_4px_0_#111114] overflow-hidden"
                style={{ transform: "rotate(-10deg) translate(-18px, 6px)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ARTWORK.design.src} alt="" className="w-full h-full object-cover opacity-80" />
              </div>

              {/* Back-right tilted yellow card */}
              <div
                aria-hidden="true"
                className="absolute inset-x-4 top-5 bottom-8 rounded-[22px] bg-[#FFF099] border-[2.5px] border-[#111114] shadow-[4px_4px_0_#111114] overflow-hidden"
                style={{ transform: "rotate(10deg) translate(18px, 8px)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ARTWORK.data.src} alt="" className="w-full h-full object-cover opacity-80" />
              </div>

              {/* Floating doodles around card stack */}
              <SparkleDoodle className="absolute -top-3 right-2 w-9 h-9 z-20" fill="#FFFFFF" />
              <HeartDoodle className="absolute bottom-8 -left-5 w-9 h-9 z-20 -rotate-12" fill="#FFC6E3" />

              {/* Center featured card */}
              <Link
                href={featured ? `/skills/${encodeURIComponent(featured.name)}` : "/search?min_safety=green"}
                className="animate-float relative z-10 w-[86%] paper-dots-card border-[2.5px] border-[#111114] rounded-[24px] shadow-[6px_6px_0_#111114] p-3 pb-7 flex flex-col gap-2.5 group"
              >
                <div className="art-frame aspect-square w-full bg-[#A9DCFF]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={ARTWORK.mascot.src}
                    alt={ARTWORK.mascot.alt}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div
                    className="absolute bottom-2.5 left-2.5 h-9 w-9 rounded-xl border-2 border-[#111114] shadow-[2px_2px_0_#111114] flex items-center justify-center"
                    style={{ background: ARTWORK.mascot.avatarBg }}
                  >
                    <Sparkles className="h-4.5 w-4.5 text-[#111114] stroke-[2.3]" />
                  </div>
                </div>

                <div className="px-1 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-extrabold text-[14px] text-[#111114] truncate">
                        {featured ? featured.name : "SkillHub Verified"}
                      </span>
                      <VerifiedCheckBadge tone="lime" className="w-4 h-4 shrink-0" />
                    </div>
                    <div className="text-[10.5px] font-mono-code text-[#585d6b] truncate">
                      {featured ? `@${featured.source_id}` : "@skillhub/registry"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1 text-[11px] font-mono-code font-extrabold text-[#111114]">
                      <Star className="h-3 w-3 fill-[#FFE14D] stroke-[#111114] stroke-[2]" />
                      {featured ? featured.stars.toLocaleString() : "272"}
                    </div>
                    <div className="text-[9.5px] font-mono-code text-[#585d6b]">Stars</div>
                  </div>
                </div>

                {/* Protruding bottom lime pill badge (matches "12.34 ETH" badge in reference!) */}
                <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap px-4 py-1.5 rounded-full bg-[#C8FA2E] border-[2.5px] border-[#111114] shadow-[3px_3px_0_#111114] text-xs font-mono-code font-extrabold text-[#111114]">
                  {featured?.version?.safety_score != null
                    ? `SAFE · ${featured.version.safety_score}/100`
                    : "VERIFIED SAFE"}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {apiError && (
        <div className="comic-card-sm bg-[#FFD1DA] p-4 text-sm font-bold text-[#111114]">
          API unreachable ({apiError}). Please refresh or check{" "}
          <code className="font-mono-code bg-white px-1.5 py-0.5 rounded border border-[#111114]">skillhub-api</code> health.
        </div>
      )}

      {/* Boxed Telemetry Strip (echoes middle phone screen's 3-box stat row!) */}
      {stats && (
        <section className="comic-card paper-dots-card p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {[
              {
                label: "Indexed Repos",
                value: stats.total_skills.toLocaleString(),
                sub: `${stats.kinds.skill} skills · ${stats.kinds.mcp_server} MCP`,
                bg: "bg-white",
              },
              {
                label: "Green Safe",
                value: stats.grades.green.toLocaleString(),
                sub: `${greenPct}% low static risk`,
                bg: "bg-[#EFFFAD]",
              },
              {
                label: "Yellow Caution",
                value: stats.grades.yellow.toLocaleString(),
                sub: `${yellowPct}% review findings`,
                bg: "bg-[#FFF5B8]",
              },
              {
                label: "Red Flagged",
                value: stats.grades.red.toLocaleString(),
                sub: `${redPct}% blocked in MCP`,
                bg: "bg-[#FFD1DA]",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className={`${stat.bg} rounded-2xl border-2 border-[#111114] shadow-[3px_3px_0_#111114] p-4 text-center space-y-1`}
              >
                <div className="text-2xl sm:text-3xl font-extrabold font-mono-code tabular-nums text-[#111114]">
                  {stat.value}
                </div>
                <div className="text-xs font-extrabold text-[#111114]">{stat.label}</div>
                <div className="text-[10.5px] font-mono-code text-[#4a4e58] tabular-nums">{stat.sub}</div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="h-4 w-full rounded-full overflow-hidden flex border-2 border-[#111114] bg-white">
              <div
                className="bg-[#C8FA2E] border-r-2 border-[#111114] transition-all"
                style={{ width: `${greenPct}%` }}
                title={`Green: ${greenPct}%`}
              />
              <div
                className="bg-[#FFE14D] border-r-2 border-[#111114] transition-all"
                style={{ width: `${yellowPct}%` }}
                title={`Yellow: ${yellowPct}%`}
              />
              <div
                className="bg-[#FF6B86] transition-all"
                style={{ width: `${redPct}%` }}
                title={`Red: ${redPct}%`}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#111114]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#C8FA2E] border-2 border-[#111114]" /> Safe ({greenPct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#FFE14D] border-2 border-[#111114]" /> Caution ({yellowPct}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-[#FF6B86] border-2 border-[#111114]" /> Flagged ({redPct}%)
                </span>
              </div>
              <Link
                href="/stats"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border-2 border-[#111114] hover:bg-[#C8FA2E] transition"
              >
                Full safety report <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* AI Task Analyzer & Skill Picker */}
      <TaskMatcher />

      {/* Browse by Category with Pastel Illustration Thumbnails */}
      {stats?.categories && Object.keys(stats.categories).length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111114]">
                Browse by <span className="marker-lime">category</span>
              </h2>
              <p className="text-xs sm:text-sm font-medium text-[#585d6b] mt-1">
                Auto-classified from repository metadata, manifests, and declared tools.
              </p>
            </div>
            <Link href="/search" className="comic-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0">
              All filters <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {Object.entries(stats.categories)
              .sort((a, b) => b[1] - a[1])
              .map(([slug, count]) => {
                const art = getCategoryArtwork(slug);
                return (
                  <Link
                    key={slug}
                    href={`/search?category=${encodeURIComponent(slug)}`}
                    className="group comic-card-sm comic-card-hover p-2.5 flex items-center justify-between gap-2.5 bg-white"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="h-10 w-10 rounded-xl border-2 border-[#111114] overflow-hidden shrink-0"
                        style={{ backgroundColor: art.tint }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={art.src}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover group-hover:scale-110 transition-transform"
                        />
                      </div>
                      <span className="text-xs font-extrabold text-[#111114] truncate">{categoryLabel(slug)}</span>
                    </div>
                    <span className="font-mono-code text-[11px] font-extrabold tabular-nums px-2 py-0.5 rounded-full bg-[#F4F6EE] group-hover:bg-[#C8FA2E] border-[1.5px] border-[#111114] text-[#111114] shrink-0 transition-colors">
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
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] shadow-[2.5px_2.5px_0_#111114] flex items-center justify-center">
                <ShieldCheck className="h-5 w-5 text-[#111114] stroke-[2.5]" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111114]">
                Top safe skills &amp; MCPs
              </h2>
            </div>
            <p className="text-xs sm:text-sm font-medium text-[#585d6b] mt-1">
              Green-grade versions ranked by GitHub stars with zero high/critical static findings.
            </p>
          </div>
          <Link
            href="/search?min_safety=green&sort=stars"
            className="comic-btn-lime px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            Browse safe <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
          </Link>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {safeItems.map((item) => (
            <SkillCard key={item.id} skill={item} />
          ))}
        </div>
      </section>

      {/* Recently Flagged */}
      {flaggedItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#FF6B86] border-2 border-[#111114] shadow-[2.5px_2.5px_0_#111114] flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-[#111114] stroke-[2.5]" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111114]">
                  Flagged for review
                </h2>
              </div>
              <p className="text-xs sm:text-sm font-medium text-[#585d6b] mt-1">
                Automated static-rule signals — inspect redacted evidence and author replies before trusting.
              </p>
            </div>
            <Link
              href="/search?sort=flagged"
              className="comic-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5 shrink-0"
            >
              View flagged <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
            </Link>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {flaggedItems.map((item) => (
              <SkillCard key={item.id} skill={item} />
            ))}
          </div>
        </section>
      )}

      {/* Developer & Agent Studio Showcase Banner (uses wide isometric desk artwork!) */}
      <section className="comic-card overflow-hidden bg-white">
        <div className="relative aspect-[21/8] min-h-[180px] w-full border-b-[2.5px] border-[#111114] bg-[#D6C8FF]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ARTWORK.studio.src}
            alt={ARTWORK.studio.alt}
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border-2 border-[#111114] shadow-[3px_3px_0_#111114] text-xs font-extrabold text-[#111114]">
            <Bot className="h-4 w-4 stroke-[2.5]" /> Built for developers &amp; coding agents
          </div>
          <SparkleDoodle className="absolute bottom-4 right-5 w-10 h-10 pointer-events-none" fill="#C8FA2E" />
        </div>

        <div className="p-5 sm:p-7 space-y-5 paper-dots-card">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#111114]">
                Plug SkillHub into your <span className="marker-lime">workflow</span>
              </h2>
              <p className="text-xs sm:text-sm font-medium text-[#585d6b] mt-1">
                Verify by hand, enforce pinned installs in your terminal, or connect any AI coding tool via one MCP URL.
              </p>
            </div>
            <Link href="/methodology" className="comic-btn-white px-4 py-2 text-xs shrink-0">
              How scoring works
            </Link>
          </div>

          <div className="grid lg:grid-cols-3 gap-4">
            <div className="comic-card-sm p-4 bg-[#FFF099]/40 space-y-3 flex flex-col">
              <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#111114]">
                <div className="h-8 w-8 rounded-xl bg-[#A9DCFF] border-2 border-[#111114] flex items-center justify-center">
                  <Terminal className="h-4 w-4 stroke-[2.5]" />
                </div>
                Pinned CLI install
              </div>
              <pre className="text-[11px] font-mono-code bg-[#111114] border-2 border-[#111114] rounded-xl p-3.5 text-[#C8FA2E] overflow-x-auto leading-relaxed mt-auto">{`skillhub search "postgres"
skillhub info csv-stats-helper
skillhub install csv-stats-helper
skillhub audit  # checks lockfile`}</pre>
            </div>

            <div className="comic-card-sm p-4 bg-[#EFFFAD]/55 space-y-3 flex flex-col">
              <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#111114]">
                <div className="h-8 w-8 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] flex items-center justify-center">
                  <Bot className="h-4 w-4 stroke-[2.5]" />
                </div>
                Hosted Remote MCP
              </div>
              <pre className="text-[11px] font-mono-code bg-[#111114] border-2 border-[#111114] rounded-xl p-3.5 text-[#A9DCFF] overflow-x-auto leading-relaxed mt-auto">{`POST https://skillhub-api
  .malleshyadav49712.workers.dev/mcp

analyze_task · recommend_skills
list_categories · install_plan`}</pre>
            </div>

            <div className="comic-card-sm p-4 bg-[#FFC6E3]/35 space-y-3 flex flex-col">
              <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#111114]">
                <div className="h-8 w-8 rounded-xl bg-[#FFC6E3] border-2 border-[#111114] flex items-center justify-center">
                  <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                </div>
                Autonomous Monitoring
              </div>
              <ul className="space-y-2.5 text-xs font-semibold text-[#1b1e24] mt-auto">
                <li className="flex items-start gap-2">
                  <Clock className="h-4 w-4 shrink-0 mt-0.5 stroke-[2.3]" />
                  <span>Crawls GitHub, Awesome Lists, MCP Registry &amp; npm every 6 hours.</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 stroke-[2.3]" />
                  <span>Auto re-scans on new commits or whenever ruleset versions advance.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Blocks, ExternalLink, History, ShieldAlert, ShieldCheck, Sparkles, Star } from "lucide-react";
import { getSkillDetail, getSkillReadme } from "@/lib/server-api";
import { categoryLabel } from "@/lib/categories";
import { AreaScoreBars } from "@/components/AreaScoreBars";
import { FindingItem } from "@/components/FindingItem";
import { GradeBadge } from "@/components/GradeBadge";
import { InstallCommand } from "@/components/InstallCommand";
import { PermissionPills } from "@/components/PermissionPills";
import { ReadmeViewer } from "@/components/ReadmeViewer";

export const dynamic = "force-dynamic";

export default async function SkillDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const [skill, readme] = await Promise.all([
    getSkillDetail(decodedId).catch(() => null),
    getSkillReadme(decodedId).catch(() => null),
  ]);
  if (!skill) notFound();

  const ver = skill.version;
  const findings = skill.findings || [];
  const tests = skill.tests || [];
  const isMcp = skill.kind === "mcp_server";

  const sevCounts = findings.reduce<Record<string, number>>((acc, f) => {
    acc[f.severity] = (acc[f.severity] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="flex items-center gap-2 text-xs text-[#7f8ca0]">
        <Link href="/search" className="inline-flex items-center gap-1.5 hover:text-white transition">
          <ArrowLeft className="h-3.5 w-3.5" /> Explore
        </Link>
        <span>/</span>
        <span className="font-mono-code text-[#c8d2e2] truncate">{skill.name}</span>
      </div>

      {/* Hero Report Card */}
      <section className="surface-card p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex items-center gap-3 flex-wrap">
            <div
              className={`h-11 w-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                isMcp
                  ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-300"
                  : "bg-sky-500/12 border-sky-400/30 text-sky-300"
              }`}
            >
              {isMcp ? <Blocks className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">{skill.name}</h1>
                <span className="text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-full bg-[#141c2b] border border-[#243044] text-[#9aa7bc]">
                  {isMcp ? "MCP Server" : "Skill"}
                </span>
                {ver?.tag && (
                  <span className="text-[11px] font-mono-code px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-400/25 text-sky-300">
                    {ver.tag}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-code text-[#7f8ca0] mt-1">
                <span>{skill.source_id}</span>
                <span className="inline-flex items-center gap-1 text-[#b6c2d2] tabular-nums">
                  <Star className="h-3 w-3 text-amber-400 fill-amber-400/20" />
                  {skill.stars.toLocaleString()}
                </span>
                <span>License: {skill.license || "unspecified"}</span>
                <span>
                  Scanner v{ver?.scanner_version || "?"} · rules v{ver?.ruleset_version || "?"}
                </span>
              </div>
            </div>
          </div>

          <p className="text-sm sm:text-[15px] text-[#b9c6d8] leading-relaxed">
            {ver?.summary || skill.description || "Inspect the pinned repository documentation below."}
          </p>

          {skill.categories && skill.categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {skill.categories.map((slug) => (
                <Link
                  key={slug}
                  href={`/search?category=${encodeURIComponent(slug)}`}
                  className="text-[11px] font-mono-code px-2.5 py-0.5 rounded-full bg-sky-500/10 border border-sky-400/25 text-sky-200 hover:border-sky-400/60 transition"
                >
                  {categoryLabel(slug)}
                </Link>
              ))}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            {skill.homepage && (
              <a
                href={skill.homepage}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-[#04111b] transition"
              >
                View on GitHub <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <Link
              href={`/author?skill=${encodeURIComponent(skill.name)}`}
              className="text-xs font-medium px-3.5 py-2 rounded-lg bg-[#131a27] border border-[#243044] hover:border-sky-400/45 text-[#d4dce8] transition"
            >
              Claim / Request re-scan
            </Link>
          </div>
        </div>

        <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} size="lg" />
      </section>

      {ver?.safety_grade === "red" && (
        <div className="surface-card border-rose-500/40 bg-rose-500/[0.07] p-4 sm:p-5 flex items-start gap-3 text-sm text-rose-100">
          <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Flagged with critical or high-severity static signals</p>
            <p className="text-xs text-rose-200/80 mt-0.5 leading-relaxed">
              SkillHub reports automated rule evidence, not verdicts. The CLI and hosted MCP server exclude red-grade
              versions from recommendations by default.
            </p>
          </div>
        </div>
      )}

      {/* Install & Permissions */}
      <div className="grid md:grid-cols-2 gap-4">
        <InstallCommand
          name={skill.name}
          pinnedSha={ver?.commit_sha || null}
          treeHash={ver?.tree_hash || null}
          grade={ver?.safety_grade || null}
        />
        <div className="surface-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Detected permissions</span>
            <span className="text-[11px] font-mono-code text-[#7f8ca0] tabular-nums">
              {ver?.permission_labels?.length || 0} label(s)
            </span>
          </div>
          <PermissionPills labels={ver?.permission_labels || []} />
          {ver?.declared_tools && ver.declared_tools.length > 0 && (
            <p className="text-[11px] text-[#7f8ca0] pt-1 border-t border-[#1c2433]">
              Declared tools:{" "}
              <span className="font-mono-code text-[#c8d2e2]">{ver.declared_tools.join(", ")}</span>
            </p>
          )}
        </div>
      </div>

      {/* What this repository does (README / SKILL.md) */}
      {readme && readme.docs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold tracking-tight text-white">What this repository does</h2>
          <ReadmeViewer
            docs={readme.docs}
            source={skill.source}
            sourceId={skill.source_id}
            commitSha={ver?.commit_sha || null}
          />
        </section>
      )}

      {/* Performance per area */}
      <section className="space-y-3">
        <h2 className="text-xl font-bold tracking-tight text-white">Performance by task area</h2>
        <AreaScoreBars areas={ver?.performance.areas || {}} testedWith={ver?.performance.tested_with || null} />
      </section>

      {/* Findings */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight text-white">
            Static safety findings <span className="text-[#7f8ca0] font-mono-code text-base">({findings.length})</span>
          </h2>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-code uppercase">
            {sevCounts.critical && (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-300">
                {sevCounts.critical} critical
              </span>
            )}
            {sevCounts.high && (
              <span className="px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/35 text-orange-300">
                {sevCounts.high} high
              </span>
            )}
            {sevCounts.medium && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30 text-amber-300">
                {sevCounts.medium} medium
              </span>
            )}
            {sevCounts.low && (
              <span className="px-2 py-0.5 rounded-full bg-slate-500/12 border border-slate-500/30 text-slate-300">
                {sevCounts.low} low
              </span>
            )}
          </div>
        </div>
        {findings.length === 0 ? (
          <div className="surface-card p-5 flex items-center gap-3 text-sm text-emerald-300">
            <ShieldCheck className="h-5 w-5 shrink-0" />
            <span>
              No static safety rules were triggered for commit{" "}
              <code className="font-mono-code">{ver?.commit_sha.slice(0, 12)}</code>.
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {findings.map((f) => (
              <FindingItem key={f.id} finding={f} />
            ))}
          </div>
        )}
      </section>

      {/* Tests used */}
      {tests.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold tracking-tight text-white">Evaluation tasks used ({tests.length})</h2>
          <div className="grid gap-3">
            {tests.map((t) => (
              <div key={t.id} className="surface-card p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <code className="font-mono-code text-sky-300">{t.task_key}</code>
                  <span className="px-2 py-0.5 rounded-full bg-[#131a27] border border-[#232e42] text-[#9aa7bc]">{t.area}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">{t.origin}</span>
                </div>
                <p className="text-sm text-[#c8d2e2]">{t.prompt}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Version history */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[#7f8ca0]" />
          <h2 className="text-xl font-bold tracking-tight text-white">Version history</h2>
        </div>
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#111722] text-[#7f8ca0] border-b border-[#1e2633]">
              <tr>
                <th className="px-4 py-3 font-medium">Commit SHA</th>
                <th className="px-4 py-3 font-medium">Tag</th>
                <th className="px-4 py-3 font-medium">Safety grade</th>
                <th className="px-4 py-3 font-medium">Scanner / Rules</th>
                <th className="px-4 py-3 font-medium">Scanned</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {skill.version_history.map((v) => (
                <tr key={v.commit_sha} className="border-b border-[#18202d] last:border-0 hover:bg-[#111722]/60 transition">
                  <td className="px-4 py-3 font-mono-code text-sky-300">{v.commit_sha.slice(0, 12)}</td>
                  <td className="px-4 py-3 font-mono-code text-[#c8d2e2]">{v.tag || "—"}</td>
                  <td className="px-4 py-3">
                    <GradeBadge grade={v.safety_grade} score={v.safety_score} />
                    {v.grade_regression && (
                      <span className="ml-2 text-[10px] text-rose-300 font-mono-code">
                        regression from {v.previous_grade}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-[#7f8ca0]">
                    {v.scanner_version} / {v.ruleset_version}
                  </td>
                  <td className="px-4 py-3 text-[#7f8ca0]">
                    {v.scanned_at ? new Date(v.scanned_at).toLocaleDateString() : "pending"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

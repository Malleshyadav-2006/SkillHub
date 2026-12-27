import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, History, ShieldAlert, ShieldCheck, Star } from "lucide-react";
import { categoryLabel } from "@/lib/categories";
import { getSkillDetail, getSkillReadme } from "@/lib/server-api";
import { cleanSummary, formatShortLicense } from "@/lib/text";
import { AreaScoreBars } from "@/components/AreaScoreBars";
import { SparkleDoodle, VerifiedCheckBadge } from "@/components/Doodles";
import { FindingItem } from "@/components/FindingItem";
import { GradeBadge } from "@/components/GradeBadge";
import { InstallCommand } from "@/components/InstallCommand";
import { LiveEvalPanel } from "@/components/LiveEvalPanel";
import { PermissionPills } from "@/components/PermissionPills";
import { ReadmeViewer } from "@/components/ReadmeViewer";
import { OwnerAvatar, RepoArtwork } from "@/components/RepoArtwork";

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
  const gradeTone =
    ver?.safety_grade === "green"
      ? "lime"
      : ver?.safety_grade === "yellow"
        ? "yellow"
        : ver?.safety_grade === "red"
          ? "coral"
          : "sky";

  const sevCounts = findings.reduce<Record<string, number>>((acc, f) => {
    acc[f.severity] = (acc[f.severity] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Breadcrumb bar */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/search"
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border-2 border-[#111114] shadow-[2.5px_2.5px_0_#111114] text-xs font-extrabold text-[#111114] hover:bg-[#C8FA2E] transition"
        >
          <ArrowLeft className="h-3.5 w-3.5 stroke-[2.5]" /> Back to Explore
        </Link>
        <span className="font-mono-code text-xs font-bold text-[#585d6b] truncate">
          /{skill.name}
        </span>
      </div>

      {/* HERO REPORT CARD — Inspired directly by reference middle + right screens */}
      <section className="comic-card paper-dots-card p-5 sm:p-7 grid lg:grid-cols-12 gap-6 items-center relative overflow-hidden">
        <SparkleDoodle className="hidden lg:block absolute top-4 right-5 w-8 h-8 pointer-events-none" fill="#C8FA2E" />

        {/* Left: Full unclipped 1200x630 GitHub Repo Social Card */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="shadow-[4px_4px_0_#111114] rounded-[15px]">
            <RepoArtwork
              name={skill.name}
              source={skill.source}
              sourceId={skill.source_id}
              kind={skill.kind}
              categories={skill.categories}
              avatarSize="lg"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-[#111114] text-[#C8FA2E] border-2 border-[#111114] text-[10.5px] font-mono-code font-extrabold uppercase">
              {isMcp ? "MCP Server" : "AI Skill"}
            </span>
            {ver?.tag && (
              <span className="px-2.5 py-1 rounded-full bg-[#C8FA2E] border-2 border-[#111114] text-[10.5px] font-mono-code font-extrabold text-[#111114]">
                {ver.tag}
              </span>
            )}
          </div>
        </div>

        {/* Right: Title, Bio, 3 Boxed Stats, Score Ring & Lime CTA */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-start gap-3">
            <OwnerAvatar
              source={skill.source}
              sourceId={skill.source_id}
              name={skill.name}
              kind={skill.kind}
              categories={skill.categories}
              size="lg"
            />
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#111114]">{skill.name}</h1>
                <VerifiedCheckBadge tone={gradeTone} className="w-6 h-6 shrink-0" />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-code font-semibold text-[#585d6b]">
                <span>@{skill.source_id}</span>
                <span title={skill.license || undefined}>· License: {formatShortLicense(skill.license)}</span>
                <span>
                  · Scanner v{ver?.scanner_version || "?"} / rules v{ver?.ruleset_version || "?"}
                </span>
              </div>
            </div>
          </div>

          <p className="text-sm sm:text-[15px] text-[#26272e] font-medium leading-relaxed line-clamp-5">
            {cleanSummary(ver?.summary, skill.description)}
          </p>

          {skill.categories && skill.categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {skill.categories.map((slug) => (
                <Link
                  key={slug}
                  href={`/search?category=${encodeURIComponent(slug)}`}
                  className="text-[11px] font-mono-code font-bold px-3 py-0.5 rounded-full bg-[#EFFFAD] border-2 border-[#111114] text-[#111114] hover:bg-[#C8FA2E] transition"
                >
                  {categoryLabel(slug)}
                </Link>
              ))}
            </div>
          )}

          {/* 3 Chunky Boxed Stats + Safety Score Ring */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 pt-1">
            <div className="grid grid-cols-3 gap-2.5 flex-1">
              <div className="rounded-2xl border-2 border-[#111114] bg-white p-3 text-center">
                <div className="text-base sm:text-lg font-extrabold font-mono-code tabular-nums text-[#111114] inline-flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 fill-[#FFE14D] stroke-[#111114] stroke-[2]" />
                  {skill.stars.toLocaleString()}
                </div>
                <div className="text-[10px] font-bold text-[#585d6b] mt-0.5">Stars</div>
              </div>
              <div className="rounded-2xl border-2 border-[#111114] bg-white p-3 text-center">
                <div className="text-base sm:text-lg font-extrabold font-mono-code tabular-nums text-[#111114]">
                  {findings.length}
                </div>
                <div className="text-[10px] font-bold text-[#585d6b] mt-0.5">Findings</div>
              </div>
              <div className="rounded-2xl border-2 border-[#111114] bg-white p-3 text-center">
                <div className="text-base sm:text-lg font-extrabold font-mono-code tabular-nums text-[#111114]">
                  {ver?.file_count ?? "—"}
                </div>
                <div className="text-[10px] font-bold text-[#585d6b] mt-0.5">Files</div>
              </div>
            </div>

            <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} size="lg" />
          </div>

          {/* Primary Action Row */}
          <div className="pt-1 flex flex-wrap items-center gap-3">
            {skill.homepage && (
              <a
                href={skill.homepage}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[180px] comic-btn-lime py-2.5 px-5 text-sm inline-flex items-center justify-center gap-2"
              >
                View on GitHub <ExternalLink className="h-4 w-4 stroke-[2.5]" />
              </a>
            )}
            <Link
              href={`/author?skill=${encodeURIComponent(skill.name)}`}
              className="comic-btn-white py-2.5 px-5 text-sm"
            >
              Claim / Request re-scan
            </Link>
          </div>
        </div>
      </section>

      {ver?.safety_grade === "red" && (
        <div
          className={`comic-card-sm p-4 sm:p-5 flex items-start gap-3 text-sm text-[#111114] ${
            ver.triage_label === "likely_false_positive" ? "bg-[#EFFFAD]" : "bg-[#FFD1DA]"
          }`}
        >
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 stroke-[2.5]" />
          <div className="space-y-1">
            <p className="font-extrabold">
              {ver.triage_label === "likely_false_positive"
                ? "Static red flag — AI triage indicates likely false positive"
                : "Flagged with critical or high-severity static signals"}
            </p>
            <p className="text-xs font-medium leading-relaxed">
              {ver.triage_reason ||
                "SkillHub reports automated rule evidence, not verdicts. The CLI and hosted MCP server exclude red-grade versions from recommendations by default."}
            </p>
            {ver.triage_label && (
              <p className="text-[10.5px] font-mono-code font-bold text-[#3a3e49]">
                Triage: {ver.triage_label.replaceAll("_", " ")} · Model: {ver.triage_model || "auto"} · Findings remain fully visible below.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Install & Permissions */}
      <div className="grid md:grid-cols-2 gap-5">
        <InstallCommand
          name={skill.name}
          pinnedSha={ver?.commit_sha || null}
          treeHash={ver?.tree_hash || null}
          grade={ver?.safety_grade || null}
        />
        <div className="comic-card p-5 space-y-3.5 bg-white">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[#111114]">Detected permissions</span>
            <span className="text-[11px] font-mono-code font-bold px-2.5 py-0.5 rounded-full bg-[#F4F6EE] border-2 border-[#111114] text-[#111114] tabular-nums">
              {ver?.permission_labels?.length || 0} label(s)
            </span>
          </div>
          <PermissionPills labels={ver?.permission_labels || []} />
          {ver?.declared_tools && ver.declared_tools.length > 0 && (
            <p className="text-[11px] font-medium text-[#585d6b] pt-3 border-t-2 border-[#111114]/15">
              Declared tools:{" "}
              <span className="font-mono-code font-bold text-[#111114]">{ver.declared_tools.join(", ")}</span>
            </p>
          )}
        </div>
      </div>

      {/* What this repository does (README / SKILL.md) */}
      {readme && readme.docs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-2xl font-extrabold tracking-tight text-[#111114]">
            What this <span className="marker-lime">repository</span> does
          </h2>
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
        <h2 className="text-2xl font-extrabold tracking-tight text-[#111114]">Performance by task area</h2>
        <AreaScoreBars areas={ver?.performance.areas || {}} testedWith={ver?.performance.tested_with || null} />
        <LiveEvalPanel
          skillId={skill.id}
          skillName={skill.name}
          grade={ver?.safety_grade}
          defaultPrompt={`Give me a concise, step-by-step plan and best practices for a real-world task using ${skill.name} (${(skill.categories || ["general"]).join(", ")}).`}
        />
      </section>

      {/* Findings */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold tracking-tight text-[#111114]">
            Static safety findings{" "}
            <span className="font-mono-code text-base text-[#585d6b]">({findings.length})</span>
          </h2>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-code uppercase font-extrabold">
            {sevCounts.critical && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FF6B86] border-2 border-[#111114] text-[#111114]">
                {sevCounts.critical} critical
              </span>
            )}
            {sevCounts.high && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFB36B] border-2 border-[#111114] text-[#111114]">
                {sevCounts.high} high
              </span>
            )}
            {sevCounts.medium && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFE14D] border-2 border-[#111114] text-[#111114]">
                {sevCounts.medium} medium
              </span>
            )}
            {sevCounts.low && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#DCE5FF] border-2 border-[#111114] text-[#111114]">
                {sevCounts.low} low
              </span>
            )}
          </div>
        </div>
        {findings.length === 0 ? (
          <div className="comic-card-sm bg-[#EFFFAD] p-5 flex items-center gap-3 text-sm font-bold text-[#111114]">
            <ShieldCheck className="h-5 w-5 shrink-0 stroke-[2.5]" />
            <span>
              No static safety rules were triggered for commit{" "}
              <code className="font-mono-code bg-white px-1.5 py-0.5 rounded border border-[#111114]">
                {ver?.commit_sha.slice(0, 12)}
              </code>
              .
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
          <h2 className="text-2xl font-extrabold tracking-tight text-[#111114]">Evaluation tasks used ({tests.length})</h2>
          <div className="grid gap-3">
            {tests.map((t) => (
              <div key={t.id} className="comic-card-sm p-4 space-y-1.5 bg-white">
                <div className="flex items-center gap-2 text-xs flex-wrap">
                  <code className="font-mono-code font-bold text-[#111114] bg-[#EFFFAD] px-2 py-0.5 rounded border border-[#111114]">
                    {t.task_key}
                  </code>
                  <span className="px-2 py-0.5 rounded-full bg-[#F4F6EE] border border-[#111114] font-bold">{t.area}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#A9DCFF] border border-[#111114] font-bold">{t.origin}</span>
                </div>
                <p className="text-sm font-medium text-[#26272e]">{t.prompt}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Version history */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          <h2 className="text-2xl font-extrabold tracking-tight text-[#111114]">Version history</h2>
        </div>
        <div className="comic-card overflow-x-auto bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F6EE] text-[#111114] border-b-2 border-[#111114] font-extrabold">
              <tr>
                <th className="px-4 py-3">Commit SHA</th>
                <th className="px-4 py-3">Tag</th>
                <th className="px-4 py-3">Safety grade</th>
                <th className="px-4 py-3">Scanner / Rules</th>
                <th className="px-4 py-3">Scanned</th>
              </tr>
            </thead>
            <tbody className="tabular-nums font-medium">
              {skill.version_history.map((v) => (
                <tr key={v.commit_sha} className="border-b border-[#111114]/15 last:border-0 hover:bg-[#FAFBF6]">
                  <td className="px-4 py-3 font-mono-code font-bold text-[#111114]">{v.commit_sha.slice(0, 12)}</td>
                  <td className="px-4 py-3 font-mono-code text-[#585d6b]">{v.tag || "—"}</td>
                  <td className="px-4 py-3">
                    <GradeBadge grade={v.safety_grade} score={v.safety_score} />
                    {v.grade_regression && (
                      <span className="ml-2 text-[10px] font-mono-code font-extrabold bg-[#FFD1DA] px-1.5 py-0.5 rounded border border-[#111114]">
                        regression from {v.previous_grade}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-[#585d6b]">
                    {v.scanner_version} / {v.ruleset_version}
                  </td>
                  <td className="px-4 py-3 text-[#585d6b]">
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

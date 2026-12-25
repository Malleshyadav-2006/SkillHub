import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, History, ShieldAlert } from "lucide-react";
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

  return (
    <div className="space-y-8">
      <Link href="/search" className="inline-flex items-center gap-1.5 text-xs text-[#8b95a7] hover:text-white transition">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to registry
      </Link>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">{skill.name}</h1>
            <span className="text-[11px] font-mono-code uppercase px-2 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-[#9aa5b6]">
              {skill.kind === "mcp_server" ? "MCP Server" : "Skill"}
            </span>
            {ver?.tag && (
              <span className="text-[11px] font-mono-code px-2 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-sky-300">
                {ver.tag}
              </span>
            )}
          </div>
          <p className="text-sm font-mono-code text-[#8b95a7]">
            {skill.source_id} · License: {skill.license || "unspecified"} · Scanner v{ver?.scanner_version || "?"} / rules v
            {ver?.ruleset_version || "?"}
          </p>
          <p className="text-sm sm:text-base text-[#c8d0dc]">
            {ver?.summary || skill.description || "No summary generated yet."}
          </p>
          {skill.categories && skill.categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {skill.categories.map((slug) => (
                <Link
                  key={slug}
                  href={`/search?category=${encodeURIComponent(slug)}`}
                  className="text-[11px] font-mono-code px-2 py-0.5 rounded-md bg-sky-500/10 border border-sky-400/25 text-sky-200 hover:border-sky-400/60 transition"
                >
                  {categoryLabel(slug)}
                </Link>
              ))}
            </div>
          )}
          <div className="pt-1 flex flex-wrap items-center gap-3">
            {skill.homepage && (
              <a
                href={skill.homepage}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-[#171c26] hover:bg-[#222938] border border-[#2a3342] text-white transition"
              >
                View source <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <Link
              href={`/author?skill=${encodeURIComponent(skill.name)}`}
              className="text-xs px-3 py-1.5 rounded-lg border border-[#232a36] hover:border-sky-400/50 text-[#b8c3d4] transition"
            >
              Claim / Request re-scan
            </Link>
          </div>
        </div>

        <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} size="lg" />
      </div>

      {ver?.safety_grade === "red" && (
        <div className="surface-card border-red-500/40 bg-red-500/8 p-4 flex items-start gap-3 text-sm text-red-200">
          <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Flagged with critical or high-severity static signals</p>
            <p className="text-xs text-red-200/80 mt-0.5">
              SkillHub reports automated rule evidence, not verdicts. The CLI and MCP server block recommendations for red-grade versions by default.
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
        <div className="surface-card p-4 space-y-2.5">
          <div className="text-xs font-medium text-[#c8d0dc]">Detected permissions</div>
          <PermissionPills labels={ver?.permission_labels || []} />
          {ver?.declared_tools && ver.declared_tools.length > 0 && (
            <p className="text-[11px] text-[#8b95a7] pt-1">
              Manifest declared tools: <span className="font-mono-code text-[#c8d0dc]">{ver.declared_tools.join(", ")}</span>
            </p>
          )}
        </div>
      </div>

      {/* What this repository does (README / SKILL.md) */}
      {readme && readme.docs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-white">What this repository does</h2>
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
        <h2 className="text-lg font-semibold text-white">Performance by task area</h2>
        <AreaScoreBars areas={ver?.performance.areas || {}} testedWith={ver?.performance.tested_with || null} />
      </section>

      {/* Findings */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Static safety findings ({findings.length})</h2>
          <span className="text-xs text-[#8b95a7]">Secrets are automatically redacted before storage</span>
        </div>
        {findings.length === 0 ? (
          <div className="surface-card p-5 text-sm text-emerald-300">
            No static safety rules were triggered for commit{" "}
            <code className="font-mono-code">{ver?.commit_sha.slice(0, 12)}</code>.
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
          <h2 className="text-lg font-semibold text-white">Evaluation tasks used ({tests.length})</h2>
          <div className="grid gap-3">
            {tests.map((t) => (
              <div key={t.id} className="surface-card p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <code className="font-mono-code text-sky-300">{t.task_key}</code>
                  <span className="px-1.5 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-[#9aa5b6]">{t.area}</span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">{t.origin}</span>
                </div>
                <p className="text-sm text-[#c8d0dc]">{t.prompt}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Version history */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-4.5 w-4.5 text-[#8b95a7]" />
          <h2 className="text-lg font-semibold text-white">Version history</h2>
        </div>
        <div className="surface-card overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#151a24] text-[#8b95a7] border-b border-[#232a36]">
              <tr>
                <th className="px-4 py-2.5">Commit SHA</th>
                <th className="px-4 py-2.5">Tag</th>
                <th className="px-4 py-2.5">Grade</th>
                <th className="px-4 py-2.5">Scanner / Rules</th>
                <th className="px-4 py-2.5">Scanned</th>
              </tr>
            </thead>
            <tbody>
              {skill.version_history.map((v) => (
                <tr key={v.commit_sha} className="border-b border-[#1d232e] last:border-0">
                  <td className="px-4 py-2.5 font-mono-code text-sky-300">{v.commit_sha.slice(0, 12)}</td>
                  <td className="px-4 py-2.5 font-mono-code text-[#c8d0dc]">{v.tag || "—"}</td>
                  <td className="px-4 py-2.5">
                    <GradeBadge grade={v.safety_grade} score={v.safety_score} />
                    {v.grade_regression && (
                      <span className="ml-2 text-[10px] text-red-300 font-mono-code">
                        regression from {v.previous_grade}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono-code text-[#8b95a7]">
                    {v.scanner_version} / {v.ruleset_version}
                  </td>
                  <td className="px-4 py-2.5 text-[#8b95a7]">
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

import Link from "next/link";
import { AlertTriangle, Star } from "lucide-react";
import type { SkillCardData } from "@/lib/types";
import { categoryLabel } from "@/lib/categories";
import { cleanSummary } from "@/lib/text";
import { VerifiedCheckBadge } from "./Doodles";
import { GradeBadge } from "./GradeBadge";
import { PermissionPills } from "./PermissionPills";
import { OwnerAvatar, RepoArtwork } from "./RepoArtwork";

export function SkillCard({ skill }: { skill: SkillCardData }) {
  const ver = skill.version;
  const isMcp = skill.kind === "mcp_server";
  const overall = ver?.performance.overall;
  const gradeTone =
    ver?.safety_grade === "green"
      ? "lime"
      : ver?.safety_grade === "yellow"
        ? "yellow"
        : ver?.safety_grade === "red"
          ? "coral"
          : "sky";

  return (
    <Link
      href={`/skills/${encodeURIComponent(skill.name)}`}
      className="group comic-card comic-card-hover p-3.5 flex flex-col gap-3 h-full bg-white"
    >
      {/* Full unclipped 1200x630 GitHub repo preview card (zero text covered!) */}
      <RepoArtwork
        name={skill.name}
        source={skill.source}
        sourceId={skill.source_id}
        kind={skill.kind}
        categories={skill.categories}
      />

      {/* Owner avatar + grade badge + kind chip in crisp clean row below artwork */}
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <OwnerAvatar
            source={skill.source}
            sourceId={skill.source_id}
            name={skill.name}
            kind={skill.kind}
            categories={skill.categories}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <h3 className="font-extrabold text-[15px] text-[#111114] truncate">{skill.name}</h3>
              <VerifiedCheckBadge tone={gradeTone} className="w-4 h-4 shrink-0" />
            </div>
            <p className="text-[11px] font-mono-code text-[#585d6b] truncate">@{skill.source_id}</p>
          </div>
        </div>
        <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} />
      </div>

      {ver?.triage_label && (
        <div className="px-0.5">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full border-[1.5px] border-[#111114] text-[10px] font-mono-code font-bold text-[#111114] ${
              {
                likely_false_positive: "bg-[#EFFFAD]",
                confirmed_risk: "bg-[#FFD1DA]",
                needs_review: "bg-[#FFF5B8]",
              }[ver.triage_label]
            }`}
          >
            AI Triage: {ver.triage_label.replaceAll("_", " ")}
          </span>
        </div>
      )}

      <p className="text-[12.5px] leading-relaxed text-[#3a3e49] font-medium line-clamp-2 min-h-[2.45rem] px-0.5">
        {cleanSummary(ver?.summary, skill.description)}
      </p>

      <div className="flex flex-wrap items-center gap-1.5 px-0.5">
        <span className="text-[10px] font-mono-code font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#111114] text-[#C8FA2E]">
          {isMcp ? "MCP" : "Skill"}
        </span>
        {(skill.categories || []).slice(0, 2).map((slug) => (
          <span
            key={slug}
            className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-[#F4F6EE] border-[1.5px] border-[#111114] text-[#111114]"
          >
            {categoryLabel(slug)}
          </span>
        ))}
      </div>

      <div className="px-0.5">
        <PermissionPills labels={ver?.permission_labels || []} max={2} />
      </div>

      {/* Signature chunky bottom stat bar */}
      <div className="mt-auto pt-1">
        <div className="rounded-xl border-2 border-[#111114] bg-[#FAFBF6] group-hover:bg-[#C8FA2E] px-3 py-2 flex items-center justify-between text-[11px] font-mono-code font-bold text-[#111114] tabular-nums transition-colors">
          <span className="inline-flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-[#FFE14D] stroke-[#111114] stroke-[2]" />
              {skill.stars.toLocaleString()}
            </span>
            {skill.finding_count > 0 && (
              <span className="inline-flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5 stroke-[#111114] stroke-[2.2]" />
                {skill.finding_count}
              </span>
            )}
          </span>
          <span>{overall !== null && overall !== undefined ? `${overall}% perf` : "Inspect →"}</span>
        </div>
      </div>
    </Link>
  );
}

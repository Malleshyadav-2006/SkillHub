import Link from "next/link";
import { AlertTriangle, Star } from "lucide-react";
import type { SkillCardData } from "@/lib/types";
import { categoryLabel } from "@/lib/categories";
import { GradeBadge } from "./GradeBadge";
import { PermissionPills } from "./PermissionPills";

export function SkillCard({ skill }: { skill: SkillCardData }) {
  const ver = skill.version;
  const overall = ver?.performance.overall;
  const lift = ver?.performance.overall_lift;

  return (
    <Link href={`/skills/${encodeURIComponent(skill.name)}`} className="surface-card surface-card-hover p-5 flex flex-col gap-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-white truncate">{skill.name}</h3>
            <span className="text-[10px] font-mono-code uppercase px-1.5 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-[#9aa5b6]">
              {skill.kind === "mcp_server" ? "MCP" : "SKILL"}
            </span>
          </div>
          <p className="text-xs font-mono-code text-[#8b95a7] truncate mt-0.5">{skill.source_id}</p>
        </div>
        <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} />
      </div>

      <p className="text-sm text-[#b9c3d4] line-clamp-2 min-h-[2.5rem]">
        {ver?.summary || skill.description || "No summary yet."}
      </p>

      {skill.categories && skill.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skill.categories.slice(0, 3).map((slug) => (
            <span
              key={slug}
              className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-sky-500/8 border border-sky-400/20 text-sky-200/90"
            >
              {categoryLabel(slug)}
            </span>
          ))}
        </div>
      )}

      <PermissionPills labels={ver?.permission_labels || []} />

      <div className="pt-3 mt-auto border-t border-[#1e2430] flex items-center justify-between text-xs text-[#8b95a7]">
        <div className="flex items-center gap-3 font-mono-code">
          <span className="inline-flex items-center gap-1">
            <Star className="h-3.5 w-3.5 text-amber-400/80" />
            {skill.stars}
          </span>
          {skill.finding_count > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {skill.finding_count} finding{skill.finding_count === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <div className="font-mono-code text-[#c8d0dc]">
          {overall !== null && overall !== undefined ? (
            <span>
              {overall}% pass{" "}
              {lift !== null && lift !== undefined && (
                <span className={lift > 0 ? "text-emerald-300" : "text-[#8b95a7]"}>
                  ({lift >= 0 ? "+" : ""}
                  {lift}%)
                </span>
              )}
            </span>
          ) : (
            <span className="text-[#6f7b8f]">untested</span>
          )}
        </div>
      </div>
    </Link>
  );
}

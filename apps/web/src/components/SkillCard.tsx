import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Blocks, Star, Sparkles } from "lucide-react";
import type { SkillCardData } from "@/lib/types";
import { categoryLabel } from "@/lib/categories";
import { GradeBadge } from "./GradeBadge";
import { PermissionPills } from "./PermissionPills";

export function SkillCard({ skill }: { skill: SkillCardData }) {
  const ver = skill.version;
  const overall = ver?.performance.overall;
  const lift = ver?.performance.overall_lift;
  const isMcp = skill.kind === "mcp_server";

  return (
    <Link
      href={`/skills/${encodeURIComponent(skill.name)}`}
      className="group surface-card surface-card-hover p-5 flex flex-col gap-3.5 h-full"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`mt-0.5 h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${
              isMcp
                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                : "bg-sky-500/10 border-sky-400/25 text-sky-300"
            }`}
          >
            {isMcp ? <Blocks className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-semibold text-[15px] text-white group-hover:text-sky-200 truncate transition">
                {skill.name}
              </h3>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#5e6d84] opacity-0 -translate-y-0.5 translate-x-0 group-hover:opacity-100 group-hover:text-sky-300 transition shrink-0" />
            </div>
            <p className="text-[11px] font-mono-code text-[#7f8ca0] truncate mt-0.5">{skill.source_id}</p>
          </div>
        </div>
        <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} />
      </div>

      <p className="text-[13px] leading-relaxed text-[#a9b5c7] line-clamp-2 min-h-[2.6rem]">
        {ver?.summary || skill.description || "Open report to view pinned README & static scan details."}
      </p>

      {skill.categories && skill.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skill.categories.slice(0, 2).map((slug) => (
            <span
              key={slug}
              className="text-[10px] font-mono-code font-medium px-2 py-0.5 rounded-md bg-[#121926] border border-[#232f42] text-sky-200/90"
            >
              {categoryLabel(slug)}
            </span>
          ))}
          <span className="text-[10px] font-mono-code uppercase px-1.5 py-0.5 rounded-md bg-[#0e141e] border border-[#1d2534] text-[#7f8ca0]">
            {isMcp ? "MCP" : "Skill"}
          </span>
        </div>
      )}

      <PermissionPills labels={ver?.permission_labels || []} max={3} />

      <div className="pt-3 mt-auto border-t border-[#1a2230] flex items-center justify-between text-[11px] text-[#7f8ca0]">
        <div className="flex items-center gap-3 font-mono-code tabular-nums">
          <span className="inline-flex items-center gap-1 text-[#aebad0]">
            <Star className="h-3.5 w-3.5 text-amber-400/90 fill-amber-400/15" />
            {skill.stars.toLocaleString()}
          </span>
          {skill.finding_count > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-300/95">
              <AlertTriangle className="h-3 w-3" />
              {skill.finding_count}
            </span>
          )}
        </div>
        <div className="font-mono-code tabular-nums text-[#c8d2e2]">
          {overall !== null && overall !== undefined ? (
            <span>
              {overall}%{" "}
              {lift !== null && lift !== undefined && (
                <span className={lift > 0 ? "text-emerald-300 font-semibold" : "text-[#7f8ca0]"}>
                  ({lift >= 0 ? "+" : ""}
                  {lift}%)
                </span>
              )}
            </span>
          ) : (
            <span className="text-[#5e6d84]">view report →</span>
          )}
        </div>
      </div>
    </Link>
  );
}

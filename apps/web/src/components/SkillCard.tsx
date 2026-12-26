import Link from "next/link";
import { AlertTriangle, Blocks, Sparkles, Star } from "lucide-react";
import type { SkillCardData } from "@/lib/types";
import { getSkillArtwork } from "@/lib/artwork";
import { categoryLabel } from "@/lib/categories";
import { cleanSummary } from "@/lib/text";
import { VerifiedCheckBadge } from "./Doodles";
import { GradeBadge } from "./GradeBadge";
import { PermissionPills } from "./PermissionPills";

export function SkillCard({ skill }: { skill: SkillCardData }) {
  const ver = skill.version;
  const isMcp = skill.kind === "mcp_server";
  const art = getSkillArtwork(skill.name, skill.categories);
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
      {/* Framed high-graphics pastel comic artwork (matches reference NFT cards) */}
      <div className="art-frame aspect-[16/10] w-full" style={{ backgroundColor: art.tint }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={art.src}
          alt={art.alt}
          loading="lazy"
          className="h-full w-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
        />

        {/* Top-right safety grade pill */}
        <div className="absolute top-2.5 right-2.5">
          <GradeBadge grade={ver?.safety_grade} score={ver?.safety_score} />
        </div>

        {/* Bottom-left rounded owner avatar tile */}
        <div
          className="absolute bottom-2.5 left-2.5 h-9 w-9 rounded-xl border-2 border-[#111114] shadow-[2px_2px_0_#111114] flex items-center justify-center text-[#111114]"
          style={{ background: art.avatarBg }}
          aria-hidden="true"
        >
          {isMcp ? <Blocks className="h-4.5 w-4.5 stroke-[2.3]" /> : <Sparkles className="h-4.5 w-4.5 stroke-[2.3]" />}
        </div>

        {/* Kind tag */}
        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-white border-2 border-[#111114] text-[10px] font-mono-code font-extrabold uppercase text-[#111114]">
          {isMcp ? "MCP" : "Skill"}
        </span>
      </div>

      {/* Title & author row */}
      <div className="space-y-1 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <h3 className="font-extrabold text-[15px] text-[#111114] truncate">{skill.name}</h3>
          <VerifiedCheckBadge tone={gradeTone} className="w-4.5 h-4.5 shrink-0" />
        </div>
        <p className="text-[11px] font-mono-code text-[#585d6b] truncate">@{skill.source_id}</p>
      </div>

      <p className="text-[12.5px] leading-relaxed text-[#3a3e49] font-medium line-clamp-2 min-h-[2.45rem] px-0.5">
        {cleanSummary(ver?.summary, skill.description)}
      </p>

      {skill.categories && skill.categories.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-0.5">
          {skill.categories.slice(0, 2).map((slug) => (
            <span
              key={slug}
              className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-[#F4F6EE] border-[1.5px] border-[#111114] text-[#111114]"
            >
              {categoryLabel(slug)}
            </span>
          ))}
        </div>
      )}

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

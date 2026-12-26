"use client";

import { useState } from "react";
import { Blocks, Sparkles } from "lucide-react";
import { getGitHubVisuals, getSkillArtwork } from "@/lib/artwork";

interface RepoArtworkProps {
  name: string;
  source: string;
  sourceId: string;
  kind: "skill" | "mcp_server";
  categories?: string[];
  avatarSize?: "sm" | "lg";
  children?: React.ReactNode;
}

/**
 * Shows each GitHub repository's full unclipped OpenGraph card (1200x630 / 1.9:1)
 * without covering its built-in text, falling back to SkillHub's pastel comic illustrations.
 */
export function RepoArtwork({
  name,
  source,
  sourceId,
  kind,
  categories,
  avatarSize = "sm",
  children,
}: RepoArtworkProps) {
  const gh = getGitHubVisuals(source, sourceId);
  const fallbackArt = getSkillArtwork(name, categories);
  const [useFallbackArt, setUseFallbackArt] = useState(!gh);
  const isMcp = kind === "mcp_server";

  const avatarBox =
    avatarSize === "lg"
      ? "bottom-3 left-3 h-12 w-12 rounded-2xl border-[2.5px] shadow-[3px_3px_0_#111114]"
      : "bottom-2.5 left-2.5 h-9 w-9 rounded-xl border-2 shadow-[2px_2px_0_#111114]";
  const iconCls = avatarSize === "lg" ? "h-6 w-6 stroke-[2.3]" : "h-4.5 w-4.5 stroke-[2.3]";

  return (
    <div
      className={`art-frame ${useFallbackArt ? "aspect-[16/10]" : "aspect-[1200/630]"} w-full`}
      style={{ backgroundColor: useFallbackArt ? fallbackArt.tint : "#FFFFFF" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={useFallbackArt || !gh ? fallbackArt.src : gh.ogUrl}
        alt={useFallbackArt || !gh ? fallbackArt.alt : `GitHub preview for ${sourceId}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!useFallbackArt) setUseFallbackArt(true);
        }}
        className={`h-full w-full group-hover:scale-[1.02] transition-transform duration-300 ${
          useFallbackArt ? "object-cover" : "object-contain bg-white"
        }`}
      />

      {/* Only overlay icon + badges on text-free pastel fallback artwork */}
      {useFallbackArt && (
        <>
          <div
            className={`absolute ${avatarBox} border-[#111114] flex items-center justify-center text-[#111114]`}
            style={{ background: fallbackArt.avatarBg }}
            aria-hidden="true"
          >
            {isMcp ? <Blocks className={iconCls} /> : <Sparkles className={iconCls} />}
          </div>
          {children}
        </>
      )}
    </div>
  );
}

/** Crisp square rounded owner avatar badge (real GitHub avatar with comic icon fallback). */
export function OwnerAvatar({
  source,
  sourceId,
  name,
  kind,
  categories,
  size = "sm",
}: {
  source: string;
  sourceId: string;
  name: string;
  kind: "skill" | "mcp_server";
  categories?: string[];
  size?: "sm" | "lg";
}) {
  const gh = getGitHubVisuals(source, sourceId);
  const fallbackArt = getSkillArtwork(name, categories);
  const [failed, setFailed] = useState(!gh);
  const isMcp = kind === "mcp_server";

  const cls =
    size === "lg"
      ? "h-11 w-11 rounded-2xl border-[2.5px] shadow-[2.5px_2.5px_0_#111114]"
      : "h-9 w-9 rounded-xl border-2 shadow-[2px_2px_0_#111114]";
  const iconCls = size === "lg" ? "h-5 w-5 stroke-[2.3]" : "h-4 w-4 stroke-[2.3]";

  return (
    <div
      className={`${cls} border-[#111114] overflow-hidden flex items-center justify-center text-[#111114] shrink-0 bg-white`}
      style={failed || !gh ? { background: fallbackArt.avatarBg } : undefined}
      title={gh ? `@${gh.owner}` : name}
    >
      {!failed && gh ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={gh.avatarUrl}
          alt={gh.owner}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : isMcp ? (
        <Blocks className={iconCls} />
      ) : (
        <Sparkles className={iconCls} />
      )}
    </div>
  );
}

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
  aspectClass?: string;
  avatarSize?: "sm" | "lg";
  children?: React.ReactNode;
}

/**
 * Displays each GitHub repository's real unique OpenGraph social card + real owner avatar,
 * falling back seamlessly to SkillHub's pastel comic illustrations when unavailable.
 */
export function RepoArtwork({
  name,
  source,
  sourceId,
  kind,
  categories,
  aspectClass = "aspect-[16/10]",
  avatarSize = "sm",
  children,
}: RepoArtworkProps) {
  const gh = getGitHubVisuals(source, sourceId);
  const fallbackArt = getSkillArtwork(name, categories);
  const [useFallbackArt, setUseFallbackArt] = useState(!gh);
  const [useFallbackAvatar, setUseFallbackAvatar] = useState(!gh);
  const isMcp = kind === "mcp_server";

  const avatarBox =
    avatarSize === "lg"
      ? "bottom-3 left-3 h-12 w-12 rounded-2xl border-[2.5px] shadow-[3px_3px_0_#111114]"
      : "bottom-2.5 left-2.5 h-9 w-9 rounded-xl border-2 shadow-[2px_2px_0_#111114]";

  const iconCls = avatarSize === "lg" ? "h-6 w-6 stroke-[2.3]" : "h-4.5 w-4.5 stroke-[2.3]";

  return (
    <div
      className={`art-frame ${aspectClass} w-full`}
      style={{ backgroundColor: useFallbackArt ? fallbackArt.tint : "#F6F8FA" }}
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
        className={`h-full w-full group-hover:scale-[1.03] transition-transform duration-300 ${
          useFallbackArt ? "object-cover" : "object-cover object-center"
        }`}
      />

      {/* Bottom-left rounded owner avatar (real GitHub avatar with comic icon fallback) */}
      <div
        className={`absolute ${avatarBox} border-[#111114] overflow-hidden flex items-center justify-center text-[#111114] bg-white`}
        style={useFallbackAvatar || !gh ? { background: fallbackArt.avatarBg } : undefined}
        title={gh ? `@${gh.owner}` : name}
      >
        {!useFallbackAvatar && gh ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={gh.avatarUrl}
            alt={gh.owner}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setUseFallbackAvatar(true)}
            className="h-full w-full object-cover"
          />
        ) : isMcp ? (
          <Blocks className={iconCls} />
        ) : (
          <Sparkles className={iconCls} />
        )}
      </div>

      {children}
    </div>
  );
}

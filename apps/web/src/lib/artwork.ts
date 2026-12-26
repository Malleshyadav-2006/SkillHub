export interface ArtworkMeta {
  src: string;
  alt: string;
  tint: string;
  avatarBg: string;
}

export const ARTWORK = {
  mascot: {
    src: "/illustrations/hero-mascot.webp",
    alt: "SkillHub AI agent mascot inside pastel glass capsule",
    tint: "#A9DCFF",
    avatarBg: "linear-gradient(135deg, #A9DCFF, #D6C8FF)",
  },
  studio: {
    src: "/illustrations/banner-studio.webp",
    alt: "Developer drafting AI skill blueprints on an isometric desk",
    tint: "#D6C8FF",
    avatarBg: "linear-gradient(135deg, #D6C8FF, #A9DCFF)",
  },
  rainbow: {
    src: "/illustrations/art-rainbow-safety.webp",
    alt: "Pastel rolling hills, mountain peaks, and rainbow ribbon",
    tint: "#AAF3CA",
    avatarBg: "linear-gradient(135deg, #AAF3CA, #FFF099)",
  },
  data: {
    src: "/illustrations/art-data-sql.webp",
    alt: "Floating pastel database cylinders, documents, and magnifying glass",
    tint: "#FFF099",
    avatarBg: "linear-gradient(135deg, #FFF099, #FFD2BD)",
  },
  browser: {
    src: "/illustrations/art-browser-web.webp",
    alt: "Floating globe with pastel rings, telescope, and paper airplane",
    tint: "#E5DAFF",
    avatarBg: "linear-gradient(135deg, #D6C8FF, #FFC6E3)",
  },
  security: {
    src: "/illustrations/art-security-shield.webp",
    alt: "Cartoon shield guardian holding padlock and key with git nodes",
    tint: "#AAF3CA",
    avatarBg: "linear-gradient(135deg, #C8FA2E, #AAF3CA)",
  },
  devops: {
    src: "/illustrations/art-devops-cloud.webp",
    alt: "Fluffy pastel clouds, happy server cube robot, and toy rocket",
    tint: "#A9DCFF",
    avatarBg: "linear-gradient(135deg, #A9DCFF, #AAF3CA)",
  },
  design: {
    src: "/illustrations/art-design-comms.webp",
    alt: "3D crystal cube, painter palette, heart bubbles, and lightning bolt",
    tint: "#FFC6E3",
    avatarBg: "linear-gradient(135deg, #FFC6E3, #FFF099)",
  },
} satisfies Record<string, ArtworkMeta>;

const CATEGORY_ART_MAP: Record<string, ArtworkMeta> = {
  "pdf-docs": ARTWORK.data,
  "data-sql": ARTWORK.data,
  "finance-payments": ARTWORK.data,
  "browser-scraping": ARTWORK.browser,
  "search-rag": ARTWORK.browser,
  "ai-ml-llm": ARTWORK.mascot,
  "security-audit": ARTWORK.security,
  "git-github": ARTWORK.security,
  "code-review": ARTWORK.security,
  "devops-cloud": ARTWORK.devops,
  "perf-optimization": ARTWORK.devops,
  "testing-qa": ARTWORK.devops,
  "backend-api": ARTWORK.devops,
  "mobile-apps": ARTWORK.browser,
  "game-dev": ARTWORK.design,
  "science-bio": ARTWORK.rainbow,
  "video-editing": ARTWORK.design,
  "audio-music": ARTWORK.design,
  "graphics-3d": ARTWORK.design,
  "design-media": ARTWORK.design,
  "frontend-ui": ARTWORK.design,
  "writing-marketing": ARTWORK.rainbow,
  "comms-productivity": ARTWORK.mascot,
  general: ARTWORK.rainbow,
};

const ROTATION_POOL: ArtworkMeta[] = [
  ARTWORK.rainbow,
  ARTWORK.mascot,
  ARTWORK.data,
  ARTWORK.browser,
  ARTWORK.security,
  ARTWORK.devops,
  ARTWORK.design,
];

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Rotate fallback artwork deterministically per repo so adjacent cards vary even without GitHub OG previews. */
export function getSkillArtwork(name: string, categories?: string[]): ArtworkMeta {
  const poolIdx = hashString(name || "skill") % ROTATION_POOL.length;
  const firstSpecific = categories?.find((c) => c && c !== "general" && CATEGORY_ART_MAP[c]);
  if (firstSpecific && hashString(name || "skill") % 3 === 0) {
    return CATEGORY_ART_MAP[firstSpecific];
  }
  return ROTATION_POOL[poolIdx];
}

export function getCategoryArtwork(slug: string): ArtworkMeta {
  return CATEGORY_ART_MAP[slug] || ARTWORK.rainbow;
}

const VALID_GH_SLUG = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;

/** Official GitHub OpenGraph preview card & owner avatar URLs for real indexed repositories. */
export function getGitHubVisuals(source: string, sourceId: string): { ogUrl: string; avatarUrl: string; owner: string } | null {
  if (source !== "github") return null;
  const m = VALID_GH_SLUG.exec(sourceId.trim());
  if (!m) return null;
  const owner = m[1];
  const repo = m[2];
  if (owner.toLowerCase() === "skillhub-demo") return null;
  return {
    ogUrl: `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    avatarUrl: `https://github.com/${encodeURIComponent(owner)}.png?size=96`,
    owner,
  };
}

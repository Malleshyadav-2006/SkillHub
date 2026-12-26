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
  "security-audit": ARTWORK.security,
  "git-github": ARTWORK.security,
  "devops-cloud": ARTWORK.devops,
  "testing-qa": ARTWORK.devops,
  "design-media": ARTWORK.design,
  "frontend-ui": ARTWORK.design,
  "comms-productivity": ARTWORK.design,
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

export function getSkillArtwork(name: string, categories?: string[]): ArtworkMeta {
  const firstSpecific = categories?.find((c) => c && c !== "general" && CATEGORY_ART_MAP[c]);
  if (firstSpecific) return CATEGORY_ART_MAP[firstSpecific];
  return ROTATION_POOL[hashString(name || "skill") % ROTATION_POOL.length];
}

export function getCategoryArtwork(slug: string): ArtworkMeta {
  return CATEGORY_ART_MAP[slug] || ARTWORK.rainbow;
}

export const CATEGORY_LABELS: Record<string, string> = {
  "pdf-docs": "PDF & Docs",
  "data-sql": "Data & SQL",
  "browser-scraping": "Browser & Scraping",
  "git-github": "Git & GitHub",
  "code-review": "Code Review & Refactor",
  "perf-optimization": "App Optimization",
  "frontend-ui": "Frontend & UI",
  "backend-api": "Backend & APIs",
  "mobile-apps": "Mobile Apps",
  "testing-qa": "Testing & QA",
  "security-audit": "Security & Audit",
  "devops-cloud": "DevOps & Cloud",
  "search-rag": "Search & RAG",
  "ai-ml-llm": "AI, ML & Agents",
  "game-dev": "Game Development",
  "science-bio": "Science & Research",
  "video-editing": "Video Editing",
  "audio-music": "Audio & Voice",
  "graphics-3d": "Graphics, Design & 3D",
  "design-media": "Graphics, Design & 3D",
  "writing-marketing": "Writing, SEO & Marketing",
  "comms-productivity": "Comms & Productivity",
  "finance-payments": "Finance & Payments",
  general: "General",
};

export function categoryLabel(slug: string): string {
  return CATEGORY_LABELS[slug] || slug;
}

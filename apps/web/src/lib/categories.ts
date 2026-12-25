export const CATEGORY_LABELS: Record<string, string> = {
  "pdf-docs": "PDF & Docs",
  "data-sql": "Data & SQL",
  "browser-scraping": "Browser & Scraping",
  "git-github": "Git & GitHub",
  "frontend-ui": "Frontend & UI",
  "testing-qa": "Testing & QA",
  "security-audit": "Security & Audit",
  "devops-cloud": "DevOps & Cloud",
  "search-rag": "Search & RAG",
  "comms-productivity": "Comms & Productivity",
  "finance-payments": "Finance & Payments",
  "design-media": "Design & 3D",
  general: "General",
};

export function categoryLabel(slug: string): string {
  return CATEGORY_LABELS[slug] || slug;
}

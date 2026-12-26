/** Strip raw Markdown badge/link clutter from auto-extracted repo summaries. */
export function cleanSummary(primary?: string | null, fallback?: string | null): string {
  const strip = (raw: string) =>
    raw
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[\s*\]\([^)]*\)/g, " ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^\s*[#>*_-]+\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();

  const a = primary ? strip(primary) : "";
  if (a.length >= 12 && /[A-Za-z]{3,}/.test(a)) return a;

  const b = fallback ? strip(fallback) : "";
  if (b.length >= 6) return b;

  return "Open report to inspect pinned README and static scan findings.";
}

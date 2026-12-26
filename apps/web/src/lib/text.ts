/** Strip raw Markdown badge/link/formatting clutter from auto-extracted repo summaries. */
export function cleanSummary(primary?: string | null, fallback?: string | null): string {
  const strip = (raw: string) =>
    raw
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[\s*\]\s*\([^)]*\)/g, " ")
      .replace(/\(\s*https?:\/\/[^)\s]+\s*\)/g, " ")
      .replace(/\[\s*\]/g, " ")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/\*([^*\s][^*]*)\*/g, "$1")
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

/** Shorten verbose SPDX/custom license strings for crisp UI metadata lines. */
export function formatShortLicense(license?: string | null): string {
  if (!license) return "unspecified";
  const trimmed = license.trim();
  if (trimmed.length <= 28) return trimmed;
  const firstToken = trimmed.split(/\s|\(/)[0];
  return firstToken.length >= 3 && firstToken.length <= 24 ? firstToken : `${trimmed.slice(0, 25)}…`;
}

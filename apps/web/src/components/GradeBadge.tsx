import type { SafetyGrade } from "@/lib/types";

interface GradeBadgeProps {
  grade: SafetyGrade | null | undefined;
  score: number | null | undefined;
  size?: "sm" | "lg";
}

export function GradeBadge({ grade, score, size = "sm" }: GradeBadgeProps) {
  const palette =
    grade === "green"
      ? {
          pill: "bg-emerald-500/12 text-emerald-300 border-emerald-500/30",
          dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]",
          ring: "#10b981",
          track: "rgba(16,185,129,0.16)",
          text: "text-emerald-300",
          card: "bg-emerald-500/[0.06] border-emerald-500/30",
          verdict: "Low static risk",
        }
      : grade === "yellow"
        ? {
            pill: "bg-amber-500/12 text-amber-200 border-amber-500/30",
            dot: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]",
            ring: "#f59e0b",
            track: "rgba(245,158,11,0.16)",
            text: "text-amber-300",
            card: "bg-amber-500/[0.06] border-amber-500/30",
            verdict: "Review findings",
          }
        : grade === "red"
          ? {
              pill: "bg-rose-500/12 text-rose-300 border-rose-500/30",
              dot: "bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,0.75)]",
              ring: "#f43f5e",
              track: "rgba(244,63,94,0.18)",
              text: "text-rose-300",
              card: "bg-rose-500/[0.07] border-rose-500/35",
              verdict: "Flagged by rules",
            }
          : {
              pill: "bg-slate-500/12 text-slate-300 border-slate-500/30",
              dot: "bg-slate-400",
              ring: "#64748b",
              track: "rgba(100,116,139,0.2)",
              text: "text-slate-300",
              card: "bg-slate-500/[0.06] border-slate-500/30",
              verdict: "Pending scan",
            };

  const label = grade ? grade.toUpperCase() : "UNSCANNED";

  if (size === "lg") {
    const safeScore = Math.max(0, Math.min(100, score ?? 0));
    const r = 28;
    const circ = 2 * Math.PI * r;
    const dashOffset = circ - (safeScore / 100) * circ;

    return (
      <div className={`inline-flex items-center gap-4 px-4 py-3 rounded-2xl border shrink-0 ${palette.card}`}>
        <div className="relative h-16 w-16 flex items-center justify-center">
          <svg className="h-16 w-16 -rotate-90" viewBox="0 0 68 68" aria-hidden="true">
            <circle cx="34" cy="34" r={r} fill="none" stroke={palette.track} strokeWidth="6" />
            <circle
              cx="34"
              cy="34"
              r={r}
              fill="none"
              stroke={palette.ring}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className={`absolute text-lg font-bold font-mono-code tabular-nums ${palette.text}`}>
            {score ?? "--"}
          </span>
        </div>
        <div className="leading-tight pr-1">
          <div className="flex items-center gap-1.5 text-[11px] font-mono-code font-semibold tracking-wider text-white">
            <span className={`h-2 w-2 rounded-full ${palette.dot}`} />
            {label} GRADE
          </div>
          <div className="text-xs text-[#9aa7bc] mt-1">{palette.verdict}</div>
          <div className="text-[11px] font-mono-code text-[#7f8ca0] mt-0.5 tabular-nums">Safety score / 100</div>
        </div>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono-code font-semibold tabular-nums shrink-0 ${palette.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${palette.dot}`} />
      <span>{label}</span>
      {score !== null && score !== undefined && <span className="opacity-80 font-medium">{score}</span>}
    </span>
  );
}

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
          pill: "bg-[#C8FA2E] text-[#111114]",
          card: "bg-[#EFFFAD]",
          ring: "#111114",
          ringFill: "#B3E815",
          dot: "bg-[#111114]",
          verdict: "Low static risk",
        }
      : grade === "yellow"
        ? {
            pill: "bg-[#FFE14D] text-[#111114]",
            card: "bg-[#FFF5B8]",
            ring: "#111114",
            ringFill: "#FFD000",
            dot: "bg-[#111114]",
            verdict: "Review findings",
          }
        : grade === "red"
          ? {
              pill: "bg-[#FF6B86] text-[#111114]",
              card: "bg-[#FFD1DA]",
              ring: "#111114",
              ringFill: "#FF4D6D",
              dot: "bg-[#111114]",
              verdict: "Flagged by rules",
            }
          : {
              pill: "bg-[#DCE5FF] text-[#111114]",
              card: "bg-[#EDF1FF]",
              ring: "#111114",
              ringFill: "#A9DCFF",
              dot: "bg-[#111114]",
              verdict: "Pending scan",
            };

  const label = grade ? grade.toUpperCase() : "PENDING";

  if (size === "lg") {
    const safeScore = Math.max(0, Math.min(100, score ?? 0));
    const r = 28;
    const circ = 2 * Math.PI * r;
    const dashOffset = circ - (safeScore / 100) * circ;

    return (
      <div
        className={`inline-flex items-center gap-4 px-5 py-3.5 rounded-[20px] border-[2.5px] border-[#111114] shadow-[4px_4px_0_#111114] shrink-0 ${palette.card}`}
      >
        <div className="relative h-16 w-16 flex items-center justify-center">
          <svg className="h-16 w-16 -rotate-90" viewBox="0 0 68 68" aria-hidden="true">
            <circle cx="34" cy="34" r={r} fill="#FFFFFF" stroke="#111114" strokeWidth="2.5" />
            <circle
              cx="34"
              cy="34"
              r={r - 4}
              fill="none"
              stroke={palette.ringFill}
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeDasharray={circ * 0.857}
              strokeDashoffset={dashOffset * 0.857}
            />
          </svg>
          <span className="absolute text-lg font-extrabold font-mono-code tabular-nums text-[#111114]">
            {score ?? "--"}
          </span>
        </div>
        <div className="leading-tight pr-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-code font-extrabold tracking-wider text-[#111114]">
            <span className={`h-2 w-2 rounded-full ${palette.dot}`} />
            {label} GRADE
          </div>
          <div className="text-xs font-bold text-[#111114] mt-1">{palette.verdict}</div>
          <div className="text-[11px] font-mono-code text-[#4a4e58] mt-0.5 tabular-nums">Safety score / 100</div>
        </div>
      </div>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border-2 border-[#111114] shadow-[2px_2px_0_#111114] text-[10px] font-mono-code font-extrabold tabular-nums shrink-0 ${palette.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${palette.dot}`} />
      <span>{label}</span>
      {score !== null && score !== undefined && <span className="opacity-85">{score}</span>}
    </span>
  );
}

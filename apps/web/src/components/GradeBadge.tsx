import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import type { SafetyGrade } from "@/lib/types";

interface GradeBadgeProps {
  grade: SafetyGrade | null | undefined;
  score: number | null | undefined;
  size?: "sm" | "lg";
}

export function GradeBadge({ grade, score, size = "sm" }: GradeBadgeProps) {
  const styles =
    grade === "green"
      ? "bg-emerald-500/12 text-emerald-300 border-emerald-500/30"
      : grade === "yellow"
        ? "bg-amber-500/12 text-amber-300 border-amber-500/30"
        : grade === "red"
          ? "bg-red-500/12 text-red-300 border-red-500/30"
          : "bg-slate-500/12 text-slate-300 border-slate-500/30";

  const Icon = grade === "green" ? ShieldCheck : grade === "yellow" || grade === "red" ? ShieldAlert : ShieldQuestion;
  const label = grade ? grade.toUpperCase() : "UNSCANNED";

  if (size === "lg") {
    return (
      <div className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border ${styles}`}>
        <Icon className="h-5 w-5" />
        <div className="leading-tight">
          <div className="text-[11px] font-mono-code tracking-wider opacity-80">{label}</div>
          <div className="text-lg font-semibold font-mono-code">{score ?? "--"}/100</div>
        </div>
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-mono-code font-medium ${styles}`}>
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
      {score !== null && score !== undefined && <span className="opacity-85">{score}</span>}
    </span>
  );
}

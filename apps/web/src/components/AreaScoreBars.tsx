import { FlaskConical } from "lucide-react";
import type { AreaScore } from "@/lib/types";

export function AreaScoreBars({
  areas,
  testedWith,
}: {
  areas: Record<string, AreaScore>;
  testedWith: string | null;
}) {
  const entries = Object.entries(areas);
  if (!entries.length) {
    return (
      <div className="comic-card-sm p-5 flex items-start gap-3.5 text-sm bg-white">
        <div className="h-10 w-10 rounded-xl bg-[#D6C8FF] border-2 border-[#111114] flex items-center justify-center shrink-0">
          <FlaskConical className="h-5 w-5 text-[#111114] stroke-[2.3]" />
        </div>
        <div>
          <p className="text-[#111114] font-extrabold">No benchmark runs yet for this commit</p>
          <p className="text-xs text-[#4a4e58] font-medium mt-1 leading-relaxed">
            Queue a batch evaluation via the Kaggle/Colab worker or add a{" "}
            <code className="font-mono-code font-bold bg-[#EFFFAD] px-1.5 py-0.5 rounded border border-[#111114]/30 text-[#111114]">
              skillhub-tests.yaml
            </code>{" "}
            file to your repo to measure real pass-rate lift against a no-skill baseline.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="comic-card p-5 sm:p-6 space-y-5 bg-white">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#111114]">Performance vs. no-skill baseline</h3>
          <p className="text-xs text-[#585d6b] font-medium mt-0.5">
            {testedWith ? `Tested with: ${testedWith}` : "Model and agent metadata pending"}
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-bold text-[#111114]">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#C8FA2E] border-2 border-[#111114]" /> With skill
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#D6C8FF] border-2 border-[#111114]" /> Baseline
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {entries.map(([area, info]) => {
          const passPct = Math.round(info.pass_rate * 100);
          const basePct = Math.round(info.baseline_rate * 100);
          const liftPct = Math.round(info.lift * 100);
          const confColor =
            info.confidence === "high"
              ? "bg-[#C8FA2E] text-[#111114]"
              : info.confidence === "medium"
                ? "bg-[#A9DCFF] text-[#111114]"
                : "bg-[#FFE14D] text-[#111114]";
          return (
            <div key={area} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono-code text-[#111114] font-extrabold">{area}</span>
                  <span className={`px-2 py-0.5 rounded-full border-[1.5px] border-[#111114] text-[10px] font-mono-code uppercase font-extrabold ${confColor}`}>
                    {info.confidence} conf
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F6EE] border-[1.5px] border-[#111114] text-[#111114]">
                    {info.label}
                  </span>
                </div>
                <div className="font-mono-code tabular-nums text-[#111114] font-bold">
                  <span>{passPct}%</span>{" "}
                  <span className="text-[#585d6b]">vs {basePct}%</span>{" "}
                  <span className={liftPct > 0 ? "bg-[#C8FA2E] px-1.5 py-0.5 rounded border border-[#111114]" : "text-[#585d6b]"}>
                    ({liftPct >= 0 ? "+" : ""}
                    {liftPct}% lift)
                  </span>
                </div>
              </div>

              <div className="h-4 rounded-full bg-[#F4F6EE] border-2 border-[#111114] overflow-hidden relative">
                <div className="absolute inset-y-0 left-0 bg-[#D6C8FF] border-r-2 border-[#111114]" style={{ width: `${basePct}%` }} />
                <div
                  className="absolute inset-y-0 left-0 bg-[#C8FA2E] border-r-2 border-[#111114]"
                  style={{ width: `${passPct}%` }}
                />
              </div>

              <div className="text-[11px] font-mono-code text-[#585d6b] flex items-center justify-between tabular-nums">
                <span>
                  {info.n_tasks} tasks × 3 runs ({info.n_runs} runs)
                </span>
                <span>Consistency: {Math.round(info.consistency * 100)}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

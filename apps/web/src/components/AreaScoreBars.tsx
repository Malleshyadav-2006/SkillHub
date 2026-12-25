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
      <div className="surface-card p-5 flex items-start gap-3 text-sm text-[#8b98ae]">
        <FlaskConical className="h-5 w-5 text-sky-400/80 shrink-0 mt-0.5" />
        <div>
          <p className="text-[#c8d2e2] font-medium">No benchmark runs yet for this commit</p>
          <p className="text-xs mt-1 leading-relaxed">
            Queue a batch evaluation via the Kaggle/Colab worker or add a{" "}
            <code className="font-mono-code text-sky-300">skillhub-tests.yaml</code> file to your repo to measure real pass-rate lift against a no-skill baseline.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="surface-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">Performance vs. no-skill baseline</h3>
          <p className="text-xs text-[#7f8ca0] mt-0.5">
            {testedWith ? `Tested with: ${testedWith}` : "Model and agent metadata pending"}
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[#8b98ae]">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-sky-400 to-cyan-300" /> With skill
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500/60" /> Baseline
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
              ? "text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
              : info.confidence === "medium"
                ? "text-sky-300 border-sky-400/30 bg-sky-500/10"
                : "text-amber-300 border-amber-500/30 bg-amber-500/10";
          return (
            <div key={area} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono-code text-white font-semibold">{area}</span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono-code uppercase font-medium ${confColor}`}>
                    {info.confidence} conf
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#131a27] border border-[#232e42] text-[#9aa7bc]">
                    {info.label}
                  </span>
                </div>
                <div className="font-mono-code tabular-nums text-[#c8d2e2]">
                  <span className="text-white font-semibold">{passPct}%</span>{" "}
                  <span className="text-[#7f8ca0]">vs {basePct}%</span>{" "}
                  <span className={liftPct > 0 ? "text-emerald-300 font-semibold" : "text-amber-300"}>
                    ({liftPct >= 0 ? "+" : ""}
                    {liftPct}% lift)
                  </span>
                </div>
              </div>

              <div className="h-3 rounded-full bg-[#131a27] border border-[#1f293a] overflow-hidden relative">
                <div className="absolute inset-y-0 left-0 bg-slate-500/45 rounded-full" style={{ width: `${basePct}%` }} />
                <div
                  className="absolute inset-y-0 left-0 bg-gradient-to-r from-sky-500 to-cyan-300 rounded-full"
                  style={{ width: `${passPct}%` }}
                />
              </div>

              <div className="text-[11px] font-mono-code text-[#7f8ca0] flex items-center justify-between tabular-nums">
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

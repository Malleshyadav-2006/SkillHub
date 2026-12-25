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
      <div className="surface-card p-5 text-sm text-[#8b95a7]">
        Performance benchmarks have not been run for this commit SHA yet. Queue a batch evaluation job via the Kaggle/Colab worker or add a{" "}
        <code className="font-mono-code text-sky-300">skillhub-tests.yaml</code> file.
      </div>
    );
  }

  return (
    <div className="surface-card p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">Performance vs. no-skill baseline</h3>
          <p className="text-xs text-[#8b95a7] mt-0.5">
            {testedWith ? `Tested with: ${testedWith}` : "Model and agent metadata pending"}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-[#8b95a7]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" /> With skill
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-500" /> Baseline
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
                ? "text-sky-300 border-sky-500/30 bg-sky-500/10"
                : "text-amber-300 border-amber-500/30 bg-amber-500/10";
          return (
            <div key={area} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono-code text-white font-medium">{area}</span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-code uppercase ${confColor}`}>
                    {info.confidence} conf
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-[#9aa5b6]">
                    {info.label}
                  </span>
                </div>
                <div className="font-mono-code text-[#c8d0dc]">
                  {passPct}% <span className="text-[#8b95a7]">vs {basePct}%</span>{" "}
                  <span className={liftPct > 0 ? "text-emerald-300 font-semibold" : "text-amber-300"}>
                    ({liftPct >= 0 ? "+" : ""}
                    {liftPct}% lift)
                  </span>
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-[#171c26] overflow-hidden relative">
                <div className="absolute inset-y-0 left-0 bg-slate-500/45 rounded-full" style={{ width: `${basePct}%` }} />
                <div className="absolute inset-y-0 left-0 bg-sky-400/85 rounded-full" style={{ width: `${passPct}%` }} />
              </div>

              <div className="text-[11px] text-[#8b95a7] flex items-center justify-between">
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

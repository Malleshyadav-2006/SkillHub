"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Box, CheckCircle2, FlaskConical, Play, ThumbsDown, ThumbsUp, Minus } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import type { SafetyGrade } from "@/lib/types";

interface EvalItem {
  id: string;
  prompt: string;
  model: string;
  baseline_output: string;
  with_skill_output: string;
  baseline_ms: number;
  with_skill_ms: number;
  baseline_score: number;
  with_skill_score: number;
  winner: "with_skill" | "baseline" | "tie";
  judge_reason: string;
  lift_pts: number;
  created_at: string;
  cached?: boolean;
}

interface FeedbackStats {
  worked: number;
  partial: number;
  failed: number;
  total: number;
  success_rate: number | null;
}

function FormattedAnswer({ text }: { text: string }) {
  return (
    <div className="text-xs text-[#1f2229] leading-relaxed space-y-2 max-h-72 overflow-y-auto pr-1">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h4 className="font-extrabold text-sm text-[#111114]">{children}</h4>,
          h2: ({ children }) => <h4 className="font-extrabold text-sm text-[#111114]">{children}</h4>,
          h3: ({ children }) => <h5 className="font-extrabold text-xs text-[#111114]">{children}</h5>,
          p: ({ children }) => <p className="font-medium">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-4 space-y-1 font-medium">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-4 space-y-1 font-medium">{children}</ol>,
          code: ({ className, children }) =>
            className?.includes("language-") ? (
              <code className="block font-mono-code text-[11px] bg-[#111114] text-[#EFFFAD] rounded-xl p-2.5 overflow-x-auto whitespace-pre">
                {children}
              </code>
            ) : (
              <code className="font-mono-code text-[11px] px-1 py-0.5 rounded bg-white border border-[#111114]/25">
                {children}
              </code>
            ),
          pre: ({ children }) => <div className="my-1.5">{children}</div>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

export function LiveEvalPanel({
  skillId,
  skillName,
  defaultPrompt,
  grade,
}: {
  skillId: string;
  skillName: string;
  defaultPrompt: string;
  grade: SafetyGrade | null | undefined;
}) {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [running, setRunning] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queueMsg, setQueueMsg] = useState<string | null>(null);
  const [evals, setEvals] = useState<EvalItem[]>([]);
  const [activeEval, setActiveEval] = useState<EvalItem | null>(null);
  const [feedback, setFeedback] = useState<FeedbackStats>({
    worked: 0,
    partial: 0,
    failed: 0,
    total: 0,
    success_rate: null,
  });
  const [fbSent, setFbSent] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE_URL}/v1/eval/live/${encodeURIComponent(skillId)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ evals?: EvalItem[]; feedback?: FeedbackStats }>) : null))
      .then((d) => {
        if (!alive || !d) return;
        const list = d.evals ?? [];
        setEvals(list);
        if (list.length > 0) setActiveEval(list[0]);
        if (d.feedback) setFeedback(d.feedback);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [skillId]);

  const runLiveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 10) return;
    setRunning(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/eval/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skill_id: skillId, prompt: prompt.trim() }),
      });
      const data = (await res.json()) as { eval?: EvalItem; error?: { message?: string } };
      if (!res.ok || !data.eval) throw new Error(data.error?.message || `HTTP ${res.status}`);
      setActiveEval(data.eval);
      setEvals((prev) => [data.eval!, ...prev.filter((x) => x.id !== data.eval!.id)].slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live A/B test failed");
    } finally {
      setRunning(false);
    }
  };

  const queueSandbox = async () => {
    setQueueing(true);
    setQueueMsg(null);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/eval/queue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skill_id: skillId }),
      });
      const data = (await res.json()) as { message?: string; error?: { message?: string } };
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
      setQueueMsg(data.message || "Queued for Docker sandbox run.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not queue sandbox run");
    } finally {
      setQueueing(false);
    }
  };

  const sendFeedback = async (outcome: "worked" | "partial" | "failed") => {
    setFbSent(null);
    try {
      const res = await fetch(`${API_BASE_URL}/v1/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skill_id: skillId, outcome }),
      });
      if (!res.ok) throw new Error("Failed");
      setFeedback((prev) => {
        const next = { ...prev, [outcome]: prev[outcome] + 1, total: prev.total + 1 };
        next.success_rate = Math.round(((next.worked + next.partial * 0.5) / next.total) * 100);
        return next;
      });
      setFbSent(outcome);
    } catch {
      setError("Could not record feedback.");
    }
  };

  return (
    <div className="comic-card p-5 sm:p-6 space-y-5 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] flex items-center justify-center">
              <FlaskConical className="h-4 w-4 text-[#111114] stroke-[2.5]" />
            </div>
            <h3 className="text-lg font-extrabold text-[#111114]">Live A/B Benchmark Lab</h3>
          </div>
          <p className="text-xs font-medium text-[#585d6b]">
            Text/Markdown A/B comparison on Cloudflare Workers AI — <strong>without</strong> {skillName} vs <strong>with</strong> pinned{" "}
            <code className="font-mono-code font-bold text-[#111114]">SKILL.md</code> (70B JSON-Schema blind judge). For real code execution, click{" "}
            <strong>Queue Docker Sandbox</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void queueSandbox()}
          disabled={queueing || grade === "red"}
          title={grade === "red" ? "Red-grade repos are blocked from automated sandbox runs" : "Run air-gapped Docker container test"}
          className="comic-btn-white px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Box className="h-3.5 w-3.5 stroke-[2.5]" />
          {queueing ? "Queueing..." : grade === "red" ? "Sandbox blocked (RED)" : "Queue Docker Sandbox"}
        </button>
      </div>

      <form onSubmit={runLiveTest} className="space-y-2.5">
        <textarea
          rows={2}
          minLength={10}
          maxLength={800}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Enter a realistic task prompt to compare AI output with vs without this skill..."
          className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-medium text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={running || prompt.trim().length < 10}
            className="comic-btn-lime px-5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 stroke-[2.5] fill-[#111114]" />
            {running ? "Running A/B test (~5s)..." : "Run Live A/B Test"}
          </button>
          {queueMsg && (
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#A9DCFF] border-2 border-[#111114]">
              {queueMsg}
            </span>
          )}
          {error && (
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#FFD1DA] border-2 border-[#111114]">
              {error}
            </span>
          )}
        </div>
      </form>

      {activeEval && (
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-[#EFFFAD] border-2 border-[#111114]">
            <div className="flex items-center gap-2 flex-wrap text-xs font-extrabold text-[#111114]">
              <span className="px-2.5 py-0.5 rounded-full bg-[#111114] text-[#C8FA2E] font-mono-code">
                {(() => {
                  const sign = activeEval.lift_pts >= 0 ? "+" : "";
                  if (activeEval.winner === "with_skill") return `WITH SKILL WINS (${sign}${activeEval.lift_pts} pts)`;
                  if (activeEval.winner === "baseline") return `BASELINE WINS (${activeEval.lift_pts} pts)`;
                  return `TIE (${sign}${activeEval.lift_pts} pts)`;
                })()}
              </span>
              {activeEval.cached && (
                <span className="font-mono-code text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#111114]">
                  cached
                </span>
              )}
              <span className="font-medium text-[#1b1e24]">{activeEval.judge_reason}</span>
            </div>
            <span className="text-[10.5px] font-mono-code text-[#4a4e58]">{activeEval.model.split("/").pop()}</span>
          </div>

          <div className="grid md:grid-cols-2 gap-3.5">
            <div className="rounded-2xl border-2 border-[#111114] bg-[#FAFBF6] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold text-[#111114]">
                <span>Without Skill (Baseline)</span>
                <span className="font-mono-code px-2 py-0.5 rounded-full bg-[#D6C8FF] border border-[#111114]">
                  {activeEval.baseline_score}/100 · {activeEval.baseline_ms}ms
                </span>
              </div>
              <FormattedAnswer text={activeEval.baseline_output} />
            </div>

            <div className="rounded-2xl border-2 border-[#111114] bg-[#EFFFAD]/45 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold text-[#111114]">
                <span>With Skill (SKILL.md)</span>
                <span className="font-mono-code px-2 py-0.5 rounded-full bg-[#C8FA2E] border border-[#111114]">
                  {activeEval.with_skill_score}/100 · {activeEval.with_skill_ms}ms
                </span>
              </div>
              <FormattedAnswer text={activeEval.with_skill_output} />
            </div>
          </div>
        </div>
      )}

      {evals.length > 1 && (
        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-bold">
          <span className="text-[#585d6b] py-1">Recent runs:</span>
          {evals.slice(0, 5).map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => setActiveEval(ev)}
              className={`px-2.5 py-1 rounded-full border-[1.5px] border-[#111114] cursor-pointer truncate max-w-[220px] ${
                activeEval?.id === ev.id ? "bg-[#111114] text-[#C8FA2E]" : "bg-white hover:bg-[#F4F6EE]"
              }`}
            >
              {ev.lift_pts >= 0 ? `+${ev.lift_pts}` : ev.lift_pts} · {ev.prompt.slice(0, 28)}…
            </button>
          ))}
        </div>
      )}

      {/* Real-world agent/human outcome feedback */}
      <div className="pt-3 border-t-2 border-[#111114]/15 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-bold text-[#111114]">
          Did this skill help in real work?{" "}
          {feedback.total > 0 && (
            <span className="font-mono-code text-[#585d6b]">
              ({feedback.success_rate}% helpful across {feedback.total} report{feedback.total === 1 ? "" : "s"})
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => void sendFeedback("worked")}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EFFFAD] hover:bg-[#C8FA2E] border-2 border-[#111114] cursor-pointer"
          >
            <ThumbsUp className="h-3.5 w-3.5 stroke-[2.5]" /> Worked ({feedback.worked})
          </button>
          <button
            type="button"
            onClick={() => void sendFeedback("partial")}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFF5B8] hover:bg-[#FFE14D] border-2 border-[#111114] cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5 stroke-[2.5]" /> Partial ({feedback.partial})
          </button>
          <button
            type="button"
            onClick={() => void sendFeedback("failed")}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD1DA] hover:bg-[#FF6B86] border-2 border-[#111114] cursor-pointer"
          >
            <ThumbsDown className="h-3.5 w-3.5 stroke-[2.5]" /> Failed ({feedback.failed})
          </button>
          {fbSent && (
            <span className="inline-flex items-center gap-1 text-[11px] text-[#111114]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Saved
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

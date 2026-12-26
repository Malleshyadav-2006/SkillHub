"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Copy, Sparkles, Star, Wand2 } from "lucide-react";
import { API_BASE_URL } from "@/lib/api";
import { categoryLabel } from "@/lib/categories";
import { cleanSummary } from "@/lib/text";
import { VerifiedCheckBadge } from "./Doodles";
import { GradeBadge } from "./GradeBadge";
import { OwnerAvatar } from "./RepoArtwork";

interface MatchItem {
  id: string;
  name: string;
  source: string;
  source_id: string;
  kind: "skill" | "mcp_server";
  description: string | null;
  stars: number;
  categories?: string[];
  match_score: number;
  matched_terms: string[];
  matched_categories: string[];
  confidence_level: "high" | "medium" | "low";
  why_picked: string;
  version: {
    safety_grade: "green" | "yellow" | "red" | null;
    safety_score: number | null;
    summary: string | null;
  } | null;
}

interface RecommendResponse {
  task_analysis: {
    keywords: string[];
    detected_categories: string[];
    preferred_kind: string;
  };
  alternatives_count: number;
  items: MatchItem[];
}

const SAMPLE_TASKS = [
  "Edit a video with ffmpeg and add subtitles",
  "Optimize my slow React app bundle size",
  "Review pull request for security bugs",
  "Build a Godot or Unity 2D game",
  "Analyze arXiv science papers",
  "Python FastAPI backend and SQL",
];

export function TaskMatcher() {
  const [task, setTask] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const runAnalyze = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setCopiedPrompt(false);
    try {
      const url = `${API_BASE_URL}/v1/recommend?task=${encodeURIComponent(trimmed)}&min_safety=green&limit=4`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`API returned ${res.status}`);
      const data = (await res.json()) as RecommendResponse;
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze task");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAnalyze(task);
  };

  const copyMcpPrompt = async (pick: MatchItem) => {
    const prompt = `Use SkillHub MCP (https://skillhub-api.malleshyadav49712.workers.dev/mcp) tool analyze_task for "${task.trim()}" (top pick: ${pick.name} / ${pick.source_id}), then call install_plan before installing.`;
    await navigator.clipboard.writeText(prompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const topPick = result?.items?.[0] ?? null;

  return (
    <section className="comic-card paper-dots-card p-5 sm:p-7 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D6C8FF] border-2 border-[#111114] text-[10.5px] font-mono-code font-extrabold text-[#111114]">
            <Wand2 className="h-3.5 w-3.5 stroke-[2.5]" /> AI Task Analyzer · MCP Ready
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111114]">
            Describe your task, pick the <span className="marker-lime">best skill</span>
          </h2>
          <p className="text-xs sm:text-sm font-medium text-[#585d6b]">
            Analyzes intent, expands domain synonyms, excludes red-grade repos, and ranks safest high-accuracy matches with{" "}
            <code className="font-mono-code font-bold text-[#111114]">why_picked</code> evidence.
          </p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="comic-input flex flex-col sm:flex-row sm:items-center gap-2 p-2 bg-white">
        <div className="flex items-center gap-2.5 flex-1 px-2.5">
          <Sparkles className="h-4.5 w-4.5 text-[#111114] stroke-[2.5] shrink-0" />
          <input
            type="text"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder="e.g. optimize my React app, edit video with ffmpeg, review Python PR..."
            className="w-full py-2 bg-transparent text-sm font-semibold text-[#111114] placeholder:text-[#767c8c] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !task.trim()}
          className="comic-btn-lime px-5 py-2 text-xs sm:text-sm shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
        >
          {loading ? "Analyzing..." : "Pick best skill"} <ArrowRight className="h-3.5 w-3.5 stroke-[2.5]" />
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
        {SAMPLE_TASKS.map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setTask(sample);
              void runAnalyze(sample);
            }}
            className="px-3 py-1 rounded-full bg-white hover:bg-[#EFFFAD] border-[1.5px] border-[#111114] text-[#111114] cursor-pointer transition"
          >
            {sample}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-[#FFD1DA] border-2 border-[#111114] text-xs font-bold text-[#111114]">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-code font-bold text-[#111114]">
            <span className="text-[#585d6b]">Detected:</span>
            {result.task_analysis.detected_categories.map((c) => (
              <span key={c} className="px-2.5 py-0.5 rounded-full bg-[#C8FA2E] border border-[#111114]">
                {categoryLabel(c)}
              </span>
            ))}
            {result.task_analysis.keywords.slice(0, 5).map((kw) => (
              <span key={kw} className="px-2 py-0.5 rounded-full bg-[#F4F6EE] border border-[#111114]/40">
                #{kw}
              </span>
            ))}
          </div>

          {!topPick ? (
            <div className="p-4 rounded-2xl bg-[#FFF5B8] border-2 border-[#111114] text-xs font-bold text-[#111114]">
              No green-grade match found for that phrasing yet — try shorter keywords or browse categories below.
            </div>
          ) : (
            <div className="grid lg:grid-cols-12 gap-4">
              {/* #1 Top Pick */}
              <div className="lg:col-span-7 comic-card-sm bg-[#EFFFAD] p-4 sm:p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <OwnerAvatar
                      source={topPick.source}
                      sourceId={topPick.source_id}
                      name={topPick.name}
                      kind={topPick.kind}
                      categories={topPick.categories}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <span className="inline-block text-[9.5px] font-mono-code font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#111114] text-[#C8FA2E] mb-1">
                        #1 Recommended · Score {topPick.match_score}/100
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/skills/${encodeURIComponent(topPick.name)}`}
                          className="font-extrabold text-lg text-[#111114] hover:underline truncate"
                        >
                          {topPick.name}
                        </Link>
                        <VerifiedCheckBadge tone="lime" className="w-4.5 h-4.5 shrink-0" />
                      </div>
                      <p className="text-[11px] font-mono-code text-[#3a3e49] truncate">@{topPick.source_id}</p>
                    </div>
                  </div>
                  <GradeBadge grade={topPick.version?.safety_grade} score={topPick.version?.safety_score} />
                </div>

                <p className="text-xs sm:text-sm font-medium text-[#1b1e24] line-clamp-2">
                  {cleanSummary(topPick.version?.summary, topPick.description)}
                </p>

                <div className="rounded-xl bg-white border-2 border-[#111114] px-3 py-2 text-[11px] font-mono-code font-bold text-[#111114]">
                  Why picked: <span className="font-semibold text-[#3a3e49]">{topPick.why_picked}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Link href={`/skills/${encodeURIComponent(topPick.name)}`} className="comic-btn-ink px-4 py-2 text-xs">
                    Inspect report →
                  </Link>
                  <button
                    type="button"
                    onClick={() => void copyMcpPrompt(topPick)}
                    className="comic-btn-white px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedPrompt ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : <Copy className="h-3.5 w-3.5 stroke-[2.5]" />}
                    {copiedPrompt ? "Copied MCP prompt" : "Copy Agent MCP prompt"}
                  </button>
                </div>
              </div>

              {/* Runners-up */}
              <div className="lg:col-span-5 space-y-2.5">
                {result.items.slice(1).map((item, idx) => (
                  <Link
                    key={item.id}
                    href={`/skills/${encodeURIComponent(item.name)}`}
                    className="block comic-card-sm comic-card-hover p-3 bg-white"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[11px] font-mono-code font-extrabold px-1.5 py-0.5 rounded bg-[#F4F6EE] border border-[#111114]">
                          #{idx + 2}
                        </span>
                        <div className="min-w-0">
                          <div className="font-extrabold text-xs text-[#111114] truncate">{item.name}</div>
                          <div className="text-[10px] font-mono-code text-[#585d6b] truncate">@{item.source_id}</div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-code font-extrabold px-2 py-0.5 rounded-full bg-[#C8FA2E] border border-[#111114] shrink-0">
                        {item.match_score}/100
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono-code text-[#585d6b]">
                      <span className="truncate pr-2">{item.matched_terms.slice(0, 3).join(", ")}</span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-[#111114] shrink-0">
                        <Star className="h-3 w-3 fill-[#FFE14D] stroke-[#111114] stroke-[2]" />
                        {item.stars.toLocaleString()}
                      </span>
                    </div>
                  </Link>
                ))}
                {result.alternatives_count > 0 && (
                  <Link
                    href={`/search?q=${encodeURIComponent(result.task_analysis.keywords.slice(0, 2).join(" "))}&min_safety=green`}
                    className="block text-center text-xs font-extrabold text-[#111114] underline decoration-2 decoration-[#C8FA2E] underline-offset-4 pt-1"
                  >
                    + {result.alternatives_count} more safe matches →
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

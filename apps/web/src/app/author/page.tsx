"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound } from "lucide-react";
import { submitClaim } from "@/lib/api";

export default function AuthorPage() {
  const [skillId, setSkillId] = useState("");
  const [githubUser, setGithubUser] = useState("");
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState<"repo_file" | "github_oauth">("repo_file");
  const [result, setResult] = useState<{ token?: string; instructions?: string; error?: string } | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    try {
      const res = await submitClaim({
        skill_id: skillId.trim(),
        github_username: githubUser.trim(),
        contact_email: email.trim() || undefined,
        verification_method: method,
      });
      setResult({ token: res.claim.verification_token, instructions: res.instructions });
    } catch (err) {
      setResult({ error: err instanceof Error ? err.message : "Claim failed" });
    }
  };

  return (
    <div className="space-y-8 max-w-3xl animate-fade-in">
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">For skill authors</h1>
        <p className="text-sm sm:text-base text-[#95a4ba]">
          Claim your indexed repository, add reproducible evaluation tests, reply to static findings, and verify updates.
        </p>
      </div>

      <form onSubmit={onSubmit} className="surface-card p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-sky-400" />
          <h2 className="text-lg font-semibold text-white">Claim a repository</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">Skill name, UUID, or owner/repo</span>
            <input
              required
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
              placeholder="csv-stats-helper"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white placeholder:text-[#5c6b82] focus:outline-none focus:border-sky-400 transition"
            />
          </label>
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">GitHub username</span>
            <input
              required
              value={githubUser}
              onChange={(e) => setGithubUser(e.target.value)}
              placeholder="octocat"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white placeholder:text-[#5c6b82] focus:outline-none focus:border-sky-400 transition"
            />
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">Contact email (optional)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white placeholder:text-[#5c6b82] focus:outline-none focus:border-sky-400 transition"
            />
          </label>
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">Verification method</span>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as "repo_file" | "github_oauth")}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white focus:outline-none focus:border-sky-400 transition"
            >
              <option value="repo_file">Commit verification file in repo</option>
              <option value="github_oauth">GitHub OAuth owner login</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#04111b] text-sm font-semibold transition cursor-pointer shadow-[0_1px_12px_rgba(56,189,248,0.28)]"
        >
          Generate claim token
        </button>

        {result?.error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">{result.error}</div>
        )}
        {result?.instructions && (
          <div className="p-4 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/30 space-y-2 text-xs text-emerald-200">
            <p className="font-semibold inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Verification initiated
            </p>
            <p className="text-emerald-100/90 leading-relaxed">{result.instructions}</p>
            <code className="block font-mono-code bg-[#070a0f] border border-[#1d2534] p-3 rounded-lg text-sky-300 break-all">
              {result.token}
            </code>
          </div>
        )}
      </form>

      <section className="surface-card p-6 sm:p-7 space-y-3">
        <h2 className="text-lg font-semibold text-white">
          Add author tests (<code className="font-mono-code text-sky-300 text-base">skillhub-tests.yaml</code>)
        </h2>
        <p className="text-sm text-[#b6c2d2] leading-relaxed">
          Commit a <code className="font-mono-code text-sky-300">skillhub-tests.yaml</code> file at the root of your repo to earn higher confidence scores.
        </p>
        <pre className="text-xs font-mono-code bg-[#070a0f] border border-[#1d2534] rounded-xl p-4 text-sky-200 overflow-x-auto leading-relaxed">{`version: 1
tests:
  - id: pdf-table-basic
    area: tables
    prompt: "Extract the table from invoice.pdf into an Excel file."
    fixtures: [invoice.pdf]
    checks:
      - type: file_exists
        path: output.xlsx
      - type: xlsx_columns
        path: output.xlsx
        count: 5
      - type: xlsx_sum
        path: output.xlsx
        column: Total
        equals: 1250.00`}</pre>
      </section>
    </div>
  );
}

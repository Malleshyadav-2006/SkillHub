"use client";

import { useState } from "react";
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
    <div className="space-y-8 max-w-3xl">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white">For skill authors</h1>
        <p className="text-sm text-[#8b95a7]">
          Claim your indexed repository, add reproducible tests, reply to static findings, and request re-scans.
        </p>
      </div>

      <form onSubmit={onSubmit} className="surface-card p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Claim a repository</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">Skill name, UUID, or owner/repo</span>
            <input
              required
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
              placeholder="csv-stats-helper"
              className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">GitHub username</span>
            <input
              required
              value={githubUser}
              onChange={(e) => setGithubUser(e.target.value)}
              placeholder="octocat"
              className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">Contact email (optional)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">Verification method</span>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as "repo_file" | "github_oauth")}
              className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white focus:outline-none focus:border-sky-400"
            >
              <option value="repo_file">Commit verification file in repo</option>
              <option value="github_oauth">GitHub OAuth owner login</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#041019] text-sm font-semibold cursor-pointer"
        >
          Generate claim token
        </button>

        {result?.error && <p className="text-xs text-red-300">{result.error}</p>}
        {result?.instructions && (
          <div className="p-4 rounded-lg bg-emerald-500/8 border border-emerald-500/30 space-y-2 text-xs text-emerald-200">
            <p className="font-semibold">Verification initiated</p>
            <p>{result.instructions}</p>
            <code className="block font-mono-code bg-[#090b0f] p-2 rounded text-sky-300">{result.token}</code>
          </div>
        )}
      </form>

      <section className="surface-card p-6 space-y-3">
        <h2 className="text-lg font-semibold text-white">Add author tests (`skillhub-tests.yaml`)</h2>
        <p className="text-sm text-[#c8d0dc]">
          Commit a <code className="font-mono-code text-sky-300">skillhub-tests.yaml</code> file at the root of your repo to earn higher confidence scores.
        </p>
        <pre className="text-xs font-mono-code bg-[#090b0f] border border-[#232a36] rounded-lg p-4 text-sky-200 overflow-x-auto">{`version: 1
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

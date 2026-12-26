"use client";

import { useState } from "react";
import { CheckCircle2, KeyRound, Sparkles } from "lucide-react";
import { ARTWORK } from "@/lib/artwork";
import { submitClaim } from "@/lib/api";
import { VerifiedCheckBadge } from "@/components/Doodles";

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
    <div className="space-y-8 max-w-4xl mx-auto animate-fade-in">
      {/* Author Profile Header — direct homage to the middle phone screen in reference! */}
      <div className="comic-card overflow-hidden bg-white">
        <div className="h-36 sm:h-48 w-full border-b-[2.5px] border-[#111114] bg-[#D6C8FF] relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ARTWORK.studio.src} alt={ARTWORK.studio.alt} className="h-full w-full object-cover object-center" />
        </div>
        <div className="px-6 pb-6 text-center relative">
          <div
            className="mx-auto -mt-10 h-20 w-20 rounded-[22px] border-[3px] border-[#111114] shadow-[4px_4px_0_#111114] flex items-center justify-center relative z-10"
            style={{ background: ARTWORK.mascot.avatarBg }}
          >
            <Sparkles className="h-9 w-9 text-[#111114] stroke-[2.3]" />
          </div>
          <div className="flex items-center justify-center gap-2 mt-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111114]">For Skill Authors</h1>
            <VerifiedCheckBadge tone="lime" className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-[#585d6b] max-w-xl mx-auto mt-1.5">
            Optional page for repository maintainers to claim ownership, add evaluation tests, or reply to safety findings.
          </p>
          <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-[#EFFFAD] border-2 border-[#111114] text-xs font-bold text-[#111114]">
            <span>No login required to browse or install.</span>
            <span className="hidden sm:inline">·</span>
            <span>Never asks for passwords, API keys, or GitHub tokens.</span>
          </div>
        </div>
      </div>

      <form onSubmit={onSubmit} className="comic-card p-6 sm:p-7 space-y-5 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#A9DCFF] border-2 border-[#111114] flex items-center justify-center">
            <KeyRound className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">Claim a repository</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">Skill name, UUID, or owner/repo</span>
            <input
              required
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
              placeholder="csv-stats-helper"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            />
          </label>
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">GitHub username</span>
            <input
              required
              value={githubUser}
              onChange={(e) => setGithubUser(e.target.value)}
              placeholder="octocat"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            />
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">Contact email (optional)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            />
          </label>
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">Verification method</span>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as "repo_file" | "github_oauth")}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            >
              <option value="repo_file">Commit verification file in repo</option>
              <option value="github_oauth">GitHub OAuth owner login</option>
            </select>
          </label>
        </div>
        <button type="submit" className="comic-btn-lime px-6 py-2.5 text-sm cursor-pointer">
          Generate claim token
        </button>

        {result?.error && (
          <div className="p-3.5 rounded-xl bg-[#FFD1DA] border-2 border-[#111114] text-xs font-bold text-[#111114]">
            {result.error}
          </div>
        )}
        {result?.instructions && (
          <div className="p-4 rounded-2xl bg-[#EFFFAD] border-2 border-[#111114] space-y-2 text-xs text-[#111114]">
            <p className="font-extrabold inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 stroke-[2.5]" /> Verification initiated
            </p>
            <p className="font-medium leading-relaxed">{result.instructions}</p>
            <code className="block font-mono-code bg-[#111114] text-[#C8FA2E] p-3 rounded-xl break-all">
              {result.token}
            </code>
          </div>
        )}
      </form>

      <section className="comic-card p-6 sm:p-7 space-y-3 bg-white">
        <h2 className="text-lg font-extrabold text-[#111114]">
          Add author tests (<code className="font-mono-code bg-[#EFFFAD] px-2 py-0.5 rounded border border-[#111114] text-sm">skillhub-tests.yaml</code>)
        </h2>
        <p className="text-sm font-medium text-[#26272e] leading-relaxed">
          Commit a <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">skillhub-tests.yaml</code> file at the root of your repo to earn higher confidence scores.
        </p>
        <pre className="text-xs font-mono-code bg-[#111114] border-2 border-[#111114] rounded-2xl p-4 text-[#C8FA2E] overflow-x-auto leading-relaxed">{`version: 1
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

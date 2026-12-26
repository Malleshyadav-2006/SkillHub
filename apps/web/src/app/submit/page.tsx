"use client";

import { useState } from "react";
import { PlusCircle, ShieldAlert } from "lucide-react";
import { ARTWORK } from "@/lib/artwork";
import { submitRepo, submitTakedown } from "@/lib/api";

export default function SubmitPage() {
  const [source, setSource] = useState("github");
  const [sourceId, setSourceId] = useState("");
  const [kind, setKind] = useState("skill");
  const [submitMsg, setSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [tdSource, setTdSource] = useState("");
  const [tdName, setTdName] = useState("");
  const [tdEmail, setTdEmail] = useState("");
  const [tdReason, setTdReason] = useState("");
  const [tdMsg, setTdMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const onSubmitRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMsg(null);
    try {
      const res = await submitRepo({ source, source_id: sourceId.trim(), kind });
      setSubmitMsg({ ok: true, text: res.message });
      setSourceId("");
    } catch (err) {
      setSubmitMsg({ ok: false, text: err instanceof Error ? err.message : "Submission failed" });
    }
  };

  const onSubmitTakedown = async (e: React.FormEvent) => {
    e.preventDefault();
    setTdMsg(null);
    try {
      const res = await submitTakedown({
        source_id: tdSource.trim(),
        requester_name: tdName.trim(),
        requester_email: tdEmail.trim(),
        reason: tdReason.trim(),
      });
      setTdMsg({ ok: true, text: `${res.message} (ID: ${res.takedown.id})` });
      setTdSource("");
      setTdReason("");
    } catch (err) {
      setTdMsg({ ok: false, text: err instanceof Error ? err.message : "Takedown request failed" });
    }
  };

  return (
    <div className="space-y-7 max-w-4xl mx-auto animate-fade-in">
      <div className="comic-card lime-hero-surface p-6 sm:p-8 grid sm:grid-cols-12 gap-5 items-center">
        <div className="sm:col-span-8 space-y-2">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111114]">
            Submit or <span className="marker-white">opt out</span>
          </h1>
          <p className="text-sm sm:text-base font-medium text-[#1b1e24]">
            Queue a public repository for pinned-SHA static scanning, or file an auditable delisting request.
          </p>
        </div>
        <div className="sm:col-span-4">
          <div className="art-frame aspect-[4/3] bg-[#A9DCFF] shadow-[4px_4px_0_#111114]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ARTWORK.devops.src} alt={ARTWORK.devops.alt} className="h-full w-full object-cover" />
          </div>
        </div>
      </div>

      <form onSubmit={onSubmitRepo} className="comic-card p-6 sm:p-7 space-y-5 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] flex items-center justify-center">
            <PlusCircle className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">Submit a skill or MCP server</h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">Source</span>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            >
              <option value="github">GitHub</option>
              <option value="npm">npm</option>
              <option value="pypi">PyPI</option>
              <option value="mcp-registry">MCP Registry</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs sm:col-span-2 block">
            <span className="text-[#111114] font-extrabold">Repository (owner/repo or URL)</span>
            <input
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder="owner/repo or https://github.com/owner/repo"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            />
          </label>
        </div>
        <div className="flex items-center gap-5 text-xs font-bold text-[#111114]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="kind" value="skill" checked={kind === "skill"} onChange={() => setKind("skill")} className="accent-[#111114]" />
            Skill
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="kind" value="mcp_server" checked={kind === "mcp_server"} onChange={() => setKind("mcp_server")} className="accent-[#111114]" />
            MCP Server
          </label>
        </div>
        <button type="submit" className="comic-btn-lime px-6 py-2.5 text-sm cursor-pointer">
          Queue for scan
        </button>
        {submitMsg && (
          <p className={`text-xs font-bold px-3 py-2 rounded-xl border-2 border-[#111114] inline-block ${submitMsg.ok ? "bg-[#EFFFAD]" : "bg-[#FFD1DA]"}`}>
            {submitMsg.text}
          </p>
        )}
      </form>

      <form id="takedown" onSubmit={onSubmitTakedown} className="comic-card p-6 sm:p-7 space-y-5 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#FFE14D] border-2 border-[#111114] flex items-center justify-center">
            <ShieldAlert className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">Takedown / opt-out request</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">Your name</span>
            <input required value={tdName} onChange={(e) => setTdName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]" />
          </label>
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#111114] font-extrabold">Email</span>
            <input required type="email" value={tdEmail} onChange={(e) => setTdEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]" />
          </label>
        </div>
        <label className="block space-y-1.5 text-xs">
          <span className="text-[#111114] font-extrabold">Skill name or source ID</span>
          <input required value={tdSource} onChange={(e) => setTdSource(e.target.value)} placeholder="owner/repo" className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]" />
        </label>
        <label className="block space-y-1.5 text-xs">
          <span className="text-[#111114] font-extrabold">Reason (min 10 characters)</span>
          <textarea required minLength={10} rows={3} value={tdReason} onChange={(e) => setTdReason(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-sm font-medium text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]" />
        </label>
        <button type="submit" className="comic-btn-white px-6 py-2.5 text-sm cursor-pointer">
          Submit takedown request
        </button>
        {tdMsg && (
          <p className={`text-xs font-bold px-3 py-2 rounded-xl border-2 border-[#111114] inline-block ${tdMsg.ok ? "bg-[#EFFFAD]" : "bg-[#FFD1DA]"}`}>
            {tdMsg.text}
          </p>
        )}
      </form>
    </div>
  );
}

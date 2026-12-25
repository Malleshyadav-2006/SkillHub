"use client";

import { useState } from "react";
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
    <div className="space-y-10 max-w-3xl">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white">Submit or opt out</h1>
        <p className="text-sm text-[#8b95a7]">
          Queue a public repository for static scanning, or request delisting / takedown with an auditable record.
        </p>
      </div>

      <form onSubmit={onSubmitRepo} className="surface-card p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Submit a skill or MCP server</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">Source</span>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white"
            >
              <option value="github">GitHub</option>
              <option value="npm">npm</option>
              <option value="pypi">PyPI</option>
              <option value="mcp-registry">MCP Registry</option>
            </select>
          </label>
          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="text-[#9aa5b6]">Repository (owner/repo or URL)</span>
            <input
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder="owner/repo or https://github.com/owner/repo"
              className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white"
            />
          </label>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <label className="flex items-center gap-1.5 text-[#c8d0dc]">
            <input type="radio" name="kind" value="skill" checked={kind === "skill"} onChange={() => setKind("skill")} />
            Skill
          </label>
          <label className="flex items-center gap-1.5 text-[#c8d0dc]">
            <input type="radio" name="kind" value="mcp_server" checked={kind === "mcp_server"} onChange={() => setKind("mcp_server")} />
            MCP Server
          </label>
        </div>
        <button type="submit" className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#041019] text-sm font-semibold cursor-pointer">
          Queue for scan
        </button>
        {submitMsg && <p className={`text-xs ${submitMsg.ok ? "text-emerald-300" : "text-red-300"}`}>{submitMsg.text}</p>}
      </form>

      <form id="takedown" onSubmit={onSubmitTakedown} className="surface-card p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Takedown / opt-out request</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">Your name</span>
            <input required value={tdName} onChange={(e) => setTdName(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white" />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[#9aa5b6]">Email</span>
            <input required type="email" value={tdEmail} onChange={(e) => setTdEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white" />
          </label>
        </div>
        <label className="block space-y-1 text-xs">
          <span className="text-[#9aa5b6]">Skill name or source ID</span>
          <input required value={tdSource} onChange={(e) => setTdSource(e.target.value)} placeholder="owner/repo" className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white" />
        </label>
        <label className="block space-y-1 text-xs">
          <span className="text-[#9aa5b6]">Reason (min 10 chars)</span>
          <textarea required minLength={10} rows={3} value={tdReason} onChange={(e) => setTdReason(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-sm text-white" />
        </label>
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#202736] hover:bg-[#2c364a] border border-[#3a465c] text-white text-sm font-semibold cursor-pointer">
          Submit takedown request
        </button>
        {tdMsg && <p className={`text-xs ${tdMsg.ok ? "text-emerald-300" : "text-red-300"}`}>{tdMsg.text}</p>}
      </form>
    </div>
  );
}

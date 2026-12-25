"use client";

import { useState } from "react";
import { PlusCircle, ShieldAlert } from "lucide-react";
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
    <div className="space-y-8 max-w-3xl animate-fade-in">
      <div className="space-y-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">Submit or opt out</h1>
        <p className="text-sm sm:text-base text-[#95a4ba]">
          Queue a public repository for pinned-SHA static scanning, or file an auditable delisting request.
        </p>
      </div>

      <form onSubmit={onSubmitRepo} className="surface-card p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <PlusCircle className="h-5 w-5 text-sky-400" />
          <h2 className="text-lg font-semibold text-white">Submit a skill or MCP server</h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">Source</span>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white focus:outline-none focus:border-sky-400"
            >
              <option value="github">GitHub</option>
              <option value="npm">npm</option>
              <option value="pypi">PyPI</option>
              <option value="mcp-registry">MCP Registry</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs sm:col-span-2 block">
            <span className="text-[#9aa7bc] font-medium">Repository (owner/repo or URL)</span>
            <input
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder="owner/repo or https://github.com/owner/repo"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white placeholder:text-[#5c6b82] focus:outline-none focus:border-sky-400"
            />
          </label>
        </div>
        <div className="flex items-center gap-5 text-xs">
          <label className="flex items-center gap-2 text-[#c8d2e2] cursor-pointer">
            <input type="radio" name="kind" value="skill" checked={kind === "skill"} onChange={() => setKind("skill")} className="accent-sky-400" />
            Skill
          </label>
          <label className="flex items-center gap-2 text-[#c8d2e2] cursor-pointer">
            <input type="radio" name="kind" value="mcp_server" checked={kind === "mcp_server"} onChange={() => setKind("mcp_server")} className="accent-sky-400" />
            MCP Server
          </label>
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#04111b] text-sm font-semibold transition cursor-pointer shadow-[0_1px_12px_rgba(56,189,248,0.28)]"
        >
          Queue for scan
        </button>
        {submitMsg && (
          <p className={`text-xs ${submitMsg.ok ? "text-emerald-300" : "text-rose-300"}`}>{submitMsg.text}</p>
        )}
      </form>

      <form id="takedown" onSubmit={onSubmitTakedown} className="surface-card p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="h-5 w-5 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">Takedown / opt-out request</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">Your name</span>
            <input required value={tdName} onChange={(e) => setTdName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white focus:outline-none focus:border-sky-400" />
          </label>
          <label className="space-y-1.5 text-xs block">
            <span className="text-[#9aa7bc] font-medium">Email</span>
            <input required type="email" value={tdEmail} onChange={(e) => setTdEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white focus:outline-none focus:border-sky-400" />
          </label>
        </div>
        <label className="block space-y-1.5 text-xs">
          <span className="text-[#9aa7bc] font-medium">Skill name or source ID</span>
          <input required value={tdSource} onChange={(e) => setTdSource(e.target.value)} placeholder="owner/repo" className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white focus:outline-none focus:border-sky-400" />
        </label>
        <label className="block space-y-1.5 text-xs">
          <span className="text-[#9aa7bc] font-medium">Reason (min 10 characters)</span>
          <textarea required minLength={10} rows={3} value={tdReason} onChange={(e) => setTdReason(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a0f] border border-[#243044] text-sm text-white focus:outline-none focus:border-sky-400" />
        </label>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-[#182131] hover:bg-[#233047] border border-[#2e3c54] text-white text-sm font-semibold transition cursor-pointer"
        >
          Submit takedown request
        </button>
        {tdMsg && (
          <p className={`text-xs ${tdMsg.ok ? "text-emerald-300" : "text-rose-300"}`}>{tdMsg.text}</p>
        )}
      </form>
    </div>
  );
}

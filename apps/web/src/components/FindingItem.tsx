"use client";

import { useState } from "react";
import { MessageSquareReply } from "lucide-react";
import { postFindingReply } from "@/lib/api";
import type { Finding, FindingReply } from "@/lib/types";

export function FindingItem({ finding }: { finding: Finding }) {
  const [replies, setReplies] = useState<FindingReply[]>(finding.replies || []);
  const [open, setOpen] = useState(false);
  const [handle, setHandle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const meta =
    finding.severity === "critical"
      ? { badge: "bg-rose-500/15 text-rose-300 border-rose-500/35", stripe: "border-l-rose-500" }
      : finding.severity === "high"
        ? { badge: "bg-orange-500/15 text-orange-300 border-orange-500/35", stripe: "border-l-orange-500" }
        : finding.severity === "medium"
          ? { badge: "bg-amber-500/12 text-amber-300 border-amber-500/30", stripe: "border-l-amber-400" }
          : { badge: "bg-slate-500/12 text-slate-300 border-slate-500/30", stripe: "border-l-slate-500" };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("Posting...");
    try {
      const res = await postFindingReply(finding.id, { author_handle: handle.trim(), body: body.trim() });
      setReplies((prev) => [...prev, { ...res.reply, verified_owner: false }]);
      setHandle("");
      setBody("");
      setOpen(false);
      setStatus(null);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to post reply");
    }
  };

  return (
    <div className={`surface-card border-l-[3px] ${meta.stripe} p-4 sm:p-5 space-y-2.5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-full border font-semibold ${meta.badge}`}>
            {finding.severity}
          </span>
          <code className="text-xs font-mono-code text-sky-300 font-medium">{finding.rule_id}</code>
        </div>
        <span className="text-[11px] font-mono-code text-[#7f8ca0]">
          {finding.file_path}
          {finding.line ? `:${finding.line}` : ""}
        </span>
      </div>

      <p className="text-sm text-[#d4dce8] leading-relaxed">{finding.message}</p>

      {finding.snippet_redacted && (
        <pre className="text-xs font-mono-code bg-[#070a0f] border border-[#1d2534] rounded-xl p-3.5 overflow-x-auto text-[#aeb9ca]">
          {finding.snippet_redacted}
        </pre>
      )}

      {replies.length > 0 && (
        <div className="pl-3.5 border-l-2 border-[#2a3548] space-y-2 pt-1">
          {replies.map((r) => (
            <div key={r.id} className="text-xs leading-relaxed">
              <span className="font-mono-code text-sky-300 font-medium">@{r.author_handle}</span>
              <span className="text-[#9aa7bc]"> — {r.body}</span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-[#7f8ca0] hover:text-sky-300 transition cursor-pointer"
        >
          <MessageSquareReply className="h-3.5 w-3.5" />
          {open ? "Cancel reply" : "Author reply / dispute finding"}
        </button>

        {open && (
          <form onSubmit={onSubmit} className="mt-3 space-y-2.5 bg-[#090d14] border border-[#222c3d] rounded-xl p-3.5">
            <input
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="GitHub handle (e.g. yourname)"
              className="w-full px-3 py-2 rounded-lg bg-[#0f1520] border border-[#273245] text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <textarea
              required
              minLength={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              placeholder="Explain why this code is safe or link to the fix commit..."
              className="w-full px-3 py-2 rounded-lg bg-[#0f1520] border border-[#273245] text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-amber-300">{status}</span>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-[#04111b] text-xs font-semibold cursor-pointer"
              >
                Post reply
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

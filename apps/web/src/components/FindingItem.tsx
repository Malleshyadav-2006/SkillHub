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

  const sevTone =
    finding.severity === "critical"
      ? "bg-red-500/15 text-red-300 border-red-500/35"
      : finding.severity === "high"
        ? "bg-orange-500/15 text-orange-300 border-orange-500/35"
        : finding.severity === "medium"
          ? "bg-amber-500/12 text-amber-300 border-amber-500/30"
          : "bg-slate-500/12 text-slate-300 border-slate-500/30";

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
    <div className="surface-card p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-mono-code uppercase px-1.5 py-0.5 rounded border font-semibold ${sevTone}`}>
            {finding.severity}
          </span>
          <code className="text-xs font-mono-code text-sky-300">{finding.rule_id}</code>
        </div>
        <span className="text-xs font-mono-code text-[#8b95a7]">
          {finding.file_path}
          {finding.line ? `:${finding.line}` : ""}
        </span>
      </div>

      <p className="text-sm text-[#d4dce8]">{finding.message}</p>

      {finding.snippet_redacted && (
        <pre className="text-xs font-mono-code bg-[#090b0f] border border-[#232a36] rounded-lg p-3 overflow-x-auto text-[#aeb9ca]">
          {finding.snippet_redacted}
        </pre>
      )}

      {replies.length > 0 && (
        <div className="pl-3 border-l-2 border-[#2a3342] space-y-2 pt-1">
          {replies.map((r) => (
            <div key={r.id} className="text-xs">
              <span className="font-mono-code text-sky-300">@{r.author_handle}</span>
              <span className="text-[#8b95a7]"> — {r.body}</span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs text-[#8b95a7] hover:text-white transition cursor-pointer"
        >
          <MessageSquareReply className="h-3.5 w-3.5" />
          {open ? "Cancel reply" : "Author reply / dispute finding"}
        </button>

        {open && (
          <form onSubmit={onSubmit} className="mt-3 space-y-2 bg-[#0d1118] border border-[#232a36] rounded-lg p-3">
            <input
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="GitHub handle (e.g. yourname)"
              className="w-full px-3 py-1.5 rounded-md bg-[#11151d] border border-[#2a3342] text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <textarea
              required
              minLength={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              placeholder="Explain why this code is safe or link to the fix commit..."
              className="w-full px-3 py-1.5 rounded-md bg-[#11151d] border border-[#2a3342] text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-amber-300">{status}</span>
              <button
                type="submit"
                className="px-3 py-1 rounded-md bg-sky-500 hover:bg-sky-400 text-[#041019] text-xs font-semibold cursor-pointer"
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

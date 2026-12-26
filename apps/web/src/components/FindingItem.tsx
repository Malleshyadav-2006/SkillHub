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
      ? { badge: "bg-[#FF6B86] text-[#111114]", stripe: "border-l-[6px] border-l-[#FF4D6D]" }
      : finding.severity === "high"
        ? { badge: "bg-[#FFB36B] text-[#111114]", stripe: "border-l-[6px] border-l-[#FF8A3D]" }
        : finding.severity === "medium"
          ? { badge: "bg-[#FFE14D] text-[#111114]", stripe: "border-l-[6px] border-l-[#FFD000]" }
          : { badge: "bg-[#DCE5FF] text-[#111114]", stripe: "border-l-[6px] border-l-[#8EA8FF]" };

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
    <div className={`comic-card-sm ${meta.stripe} p-4 sm:p-5 space-y-2.5 bg-white`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`text-[10px] font-mono-code uppercase px-2.5 py-0.5 rounded-full border-2 border-[#111114] font-extrabold ${meta.badge}`}>
            {finding.severity}
          </span>
          <code className="text-xs font-mono-code text-[#111114] font-bold bg-[#F4F6EE] px-2 py-0.5 rounded-lg border border-[#111114]/25">
            {finding.rule_id}
          </code>
        </div>
        <span className="text-[11px] font-mono-code font-medium text-[#585d6b]">
          {finding.file_path}
          {finding.line ? `:${finding.line}` : ""}
        </span>
      </div>

      <p className="text-sm text-[#1f2229] font-medium leading-relaxed">{finding.message}</p>

      {finding.snippet_redacted && (
        <pre className="text-xs font-mono-code bg-[#111114] border-2 border-[#111114] rounded-xl p-3.5 overflow-x-auto text-[#EFFFAD]">
          {finding.snippet_redacted}
        </pre>
      )}

      {replies.length > 0 && (
        <div className="pl-3.5 border-l-[3px] border-[#111114] space-y-2 pt-1">
          {replies.map((r) => (
            <div key={r.id} className="text-xs leading-relaxed">
              <span className="font-mono-code text-[#111114] font-extrabold">@{r.author_handle}</span>
              <span className="text-[#3a3e49] font-medium"> — {r.body}</span>
            </div>
          ))}
        </div>
      )}

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111114] underline decoration-2 decoration-[#C8FA2E] underline-offset-4 hover:bg-[#EFFFAD] px-1.5 py-0.5 rounded-md transition cursor-pointer"
        >
          <MessageSquareReply className="h-3.5 w-3.5 stroke-[2.3]" />
          {open ? "Cancel reply" : "Author reply / dispute finding"}
        </button>

        {open && (
          <form onSubmit={onSubmit} className="mt-3 space-y-2.5 bg-[#FAFBF6] border-2 border-[#111114] rounded-2xl p-3.5">
            <input
              required
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="GitHub handle (e.g. yourname)"
              className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#111114] text-xs font-semibold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            />
            <textarea
              required
              minLength={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              placeholder="Explain why this code is safe or link to the fix commit..."
              className="w-full px-3 py-2 rounded-xl bg-white border-2 border-[#111114] text-xs font-medium text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#585d6b]">{status}</span>
              <button type="submit" className="px-4 py-1.5 comic-btn-lime text-xs cursor-pointer">
                Post reply
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

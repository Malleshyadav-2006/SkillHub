"use client";

import { useState } from "react";
import { Check, Copy, Lock } from "lucide-react";
import type { SafetyGrade } from "@/lib/types";

export function InstallCommand({
  name,
  pinnedSha,
  treeHash,
  grade,
}: {
  name: string;
  pinnedSha: string | null;
  treeHash: string | null;
  grade: SafetyGrade | null;
}) {
  const [copied, setCopied] = useState(false);
  const flag = grade === "yellow" ? " --allow-grade yellow" : grade === "red" ? " # BLOCKED: review findings first" : "";
  const command = `skillhub install ${name}${flag}`;

  const copy = async () => {
    await navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="surface-card p-4 space-y-2.5">
      <div className="flex items-center justify-between text-xs text-[#8b95a7]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#c8d0dc]">
          <Lock className="h-3.5 w-3.5 text-sky-400" /> Pinned install command
        </span>
        {pinnedSha && <span className="font-mono-code">sha:{pinnedSha.slice(0, 12)}</span>}
      </div>
      <div className="flex items-center justify-between gap-2 bg-[#090b0f] border border-[#232a36] rounded-lg px-3 py-2.5">
        <code className="text-xs sm:text-sm font-mono-code text-sky-300 overflow-x-auto whitespace-nowrap">{command}</code>
        <button
          onClick={copy}
          type="button"
          className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-[#171c26] hover:bg-[#222938] border border-[#2b3445] text-[#dce4f0] transition cursor-pointer"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      {treeHash && (
        <p className="text-[11px] font-mono-code text-[#8b95a7] truncate">
          Expected tree_hash (SHA-256): {treeHash}
        </p>
      )}
    </div>
  );
}

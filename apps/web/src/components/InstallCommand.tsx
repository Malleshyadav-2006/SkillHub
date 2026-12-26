"use client";

import { useState } from "react";
import { Check, Copy, Lock, Sparkles, Terminal } from "lucide-react";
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
  const [tab, setTab] = useState<"cli" | "mcp">("cli");
  const [copied, setCopied] = useState(false);

  const flag = grade === "yellow" ? " --allow-grade yellow" : grade === "red" ? " # BLOCKED: review findings first" : "";
  const cliCommand = `skillhub install ${name}${flag}`;
  const mcpPrompt = `Use SkillHub MCP (https://skillhub-api.malleshyadav49712.workers.dev/mcp) to run install_plan for "${name}" and wait for my approval.`;
  const activeText = tab === "cli" ? cliCommand : mcpPrompt;

  const copy = async () => {
    await navigator.clipboard.writeText(activeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="comic-card overflow-hidden bg-white">
      <div className="px-4 py-3 bg-[#F4F6EE] border-b-2 border-[#111114] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTab("cli");
              setCopied(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-bold border-2 transition cursor-pointer ${
              tab === "cli"
                ? "bg-[#111114] text-[#C8FA2E] border-[#111114]"
                : "bg-white text-[#111114] border-[#111114] hover:bg-[#EFFFAD]"
            }`}
          >
            <Terminal className="h-3.5 w-3.5 stroke-[2.3]" /> CLI install
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("mcp");
              setCopied(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-bold border-2 transition cursor-pointer ${
              tab === "mcp"
                ? "bg-[#111114] text-[#C8FA2E] border-[#111114]"
                : "bg-white text-[#111114] border-[#111114] hover:bg-[#EFFFAD]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 stroke-[2.3]" /> Agent MCP
          </button>
        </div>

        {pinnedSha && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border-2 border-[#111114] text-[10px] font-mono-code font-bold text-[#111114]">
            <Lock className="h-3 w-3 stroke-[2.3]" />
            {pinnedSha.slice(0, 10)}
          </span>
        )}
      </div>

      <div className="p-4 space-y-3">
        <div className="rounded-xl bg-[#111114] border-2 border-[#111114] px-3.5 py-3 overflow-x-auto">
          <code
            className={`text-xs font-mono-code whitespace-nowrap font-medium ${
              tab === "cli" ? "text-[#C8FA2E]" : "text-[#A9DCFF]"
            }`}
          >
            {activeText}
          </code>
        </div>

        <button
          onClick={copy}
          type="button"
          className="w-full comic-btn-lime py-2.5 px-4 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {copied ? <Check className="h-4 w-4 stroke-[3]" /> : <Copy className="h-4 w-4 stroke-[2.5]" />}
          {copied ? "Copied to clipboard!" : tab === "cli" ? "Copy pinned install command" : "Copy Agent MCP prompt"}
        </button>

        {treeHash && (
          <p className="text-[10.5px] font-mono-code text-[#585d6b] truncate">
            SHA-256 tree_hash: {treeHash}
          </p>
        )}
      </div>
    </div>
  );
}

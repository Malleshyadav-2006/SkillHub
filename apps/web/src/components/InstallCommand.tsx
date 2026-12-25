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
    <div className="surface-card overflow-hidden">
      <div className="px-4 py-2.5 bg-[#111722] border-b border-[#1e2633] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setTab("cli");
              setCopied(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
              tab === "cli"
                ? "bg-[#1c2536] text-white border border-[#2f3d54]"
                : "text-[#7f8ca0] hover:text-white border border-transparent"
            }`}
          >
            <Terminal className="h-3.5 w-3.5 text-sky-400" /> CLI install
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("mcp");
              setCopied(false);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
              tab === "mcp"
                ? "bg-[#1c2536] text-white border border-[#2f3d54]"
                : "text-[#7f8ca0] hover:text-white border border-transparent"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" /> Agent MCP
          </button>
        </div>

        {pinnedSha && (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono-code text-[#8b98ae]">
            <Lock className="h-3 w-3 text-sky-400" />
            {pinnedSha.slice(0, 10)}
          </span>
        )}
      </div>

      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 bg-[#070a0f] border border-[#1f2837] rounded-xl px-3.5 py-2.5">
          <code
            className={`text-xs font-mono-code overflow-x-auto whitespace-nowrap ${
              tab === "cli" ? "text-sky-300" : "text-emerald-300"
            }`}
          >
            {activeText}
          </code>
          <button
            onClick={copy}
            type="button"
            className="shrink-0 inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-[#161e2c] hover:bg-[#202b3e] border border-[#2b374d] text-[#dce4f0] transition cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        {treeHash && (
          <p className="text-[11px] font-mono-code text-[#707f95] truncate">
            SHA-256 tree_hash: {treeHash}
          </p>
        )}
      </div>
    </div>
  );
}

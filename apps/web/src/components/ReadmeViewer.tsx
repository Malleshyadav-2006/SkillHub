"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import type { SkillDocItem } from "@/lib/types";

function resolveSafeUrl(rawHref: string | undefined, source: string, sourceId: string, sha: string | null): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (trimmed.startsWith("#")) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null; // block javascript:, data:, vbscript:, etc.
  if (source === "github" && sha && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(sourceId)) {
    const cleanPath = trimmed.replace(/^\.?\//, "");
    return `https://github.com/${sourceId}/blob/${sha}/${cleanPath}`;
  }
  return null;
}

function resolveImageUrl(rawSrc: string | undefined, source: string, sourceId: string, sha: string | null): string | null {
  if (!rawSrc) return null;
  const trimmed = rawSrc.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  if (source === "github" && sha && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(sourceId)) {
    const cleanPath = trimmed.replace(/^\.?\//, "");
    return `https://raw.githubusercontent.com/${sourceId}/${sha}/${cleanPath}`;
  }
  return null;
}

export function ReadmeViewer({
  docs,
  source,
  sourceId,
  commitSha,
}: {
  docs: SkillDocItem[];
  source: string;
  sourceId: string;
  commitSha: string | null;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [expanded, setExpanded] = useState(false);

  if (!docs.length) return null;
  const current = docs[Math.min(activeIdx, docs.length - 1)];
  const isLong = current.markdown.length > 2600;
  const displayMarkdown = !isLong || expanded ? current.markdown : `${current.markdown.slice(0, 2600)}\n\n...`;

  return (
    <div className="surface-card overflow-hidden">
      <div className="px-4 py-3 bg-[#151a24] border-b border-[#232a36] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <BookOpen className="h-4 w-4 text-sky-400" />
          <span className="text-xs font-semibold text-white">Documentation</span>
          <div className="flex items-center gap-1 ml-1">
            {docs.map((doc, idx) => (
              <button
                key={doc.filename}
                type="button"
                onClick={() => {
                  setActiveIdx(idx);
                  setExpanded(false);
                }}
                className={`px-2 py-0.5 rounded-md text-[11px] font-mono-code border transition cursor-pointer ${
                  idx === activeIdx
                    ? "bg-sky-500/15 border-sky-400/40 text-sky-200"
                    : "border-[#232a36] text-[#8b95a7] hover:text-white"
                }`}
              >
                {doc.filename}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#8b95a7]">
          {commitSha && <span className="font-mono-code hidden sm:inline">pinned @{commitSha.slice(0, 8)}</span>}
          {current.source_url && (
            <a
              href={current.source_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 transition"
            >
              Open on GitHub <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 text-sm text-[#cdd6e5] leading-relaxed space-y-3 overflow-x-auto">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => <h1 className="text-xl sm:text-2xl font-bold text-white pb-2 border-b border-[#232a36] mt-2">{children}</h1>,
            h2: ({ children }) => <h2 className="text-lg font-semibold text-white pt-3 pb-1 border-b border-[#1d232e]">{children}</h2>,
            h3: ({ children }) => <h3 className="text-base font-semibold text-[#eef3fa] pt-2">{children}</h3>,
            h4: ({ children }) => <h4 className="text-sm font-semibold text-[#dbe4f2] pt-1">{children}</h4>,
            p: ({ children }) => <p className="text-sm text-[#c8d2e2] leading-relaxed">{children}</p>,
            ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 text-sm text-[#c8d2e2]">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 text-sm text-[#c8d2e2]">{children}</ol>,
            blockquote: ({ children }) => (
              <blockquote className="border-l-2 border-sky-400/50 pl-3.5 py-0.5 text-[#9aa7bc] italic">{children}</blockquote>
            ),
            code: ({ className, children }) => {
              const isBlock = Boolean(className?.includes("language-"));
              if (isBlock) {
                return <code className="block font-mono-code text-xs text-sky-200 whitespace-pre overflow-x-auto">{children}</code>;
              }
              return (
                <code className="font-mono-code text-[12px] px-1.5 py-0.5 rounded bg-[#171c26] border border-[#232a36] text-sky-200">
                  {children}
                </code>
              );
            },
            pre: ({ children }) => (
              <pre className="bg-[#090b0f] border border-[#232a36] rounded-lg p-3.5 overflow-x-auto my-2">{children}</pre>
            ),
            a: ({ href, children }) => {
              const safe = resolveSafeUrl(href, source, sourceId, commitSha);
              if (!safe) return <span>{children}</span>;
              return (
                <a
                  href={safe}
                  target={safe.startsWith("#") ? undefined : "_blank"}
                  rel={safe.startsWith("#") ? undefined : "noopener noreferrer nofollow"}
                  className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
                >
                  {children}
                </a>
              );
            },
            img: ({ src, alt }) => {
              const safe = resolveImageUrl(typeof src === "string" ? src : undefined, source, sourceId, commitSha);
              if (!safe) return null;
              // eslint-disable-next-line @next/next/no-img-element
              return <img src={safe} alt={alt || ""} loading="lazy" className="max-w-full rounded-lg border border-[#232a36] my-2" />;
            },
            table: ({ children }) => (
              <div className="overflow-x-auto my-2">
                <table className="w-full text-left text-xs border border-[#232a36] border-collapse">{children}</table>
              </div>
            ),
            th: ({ children }) => <th className="px-3 py-2 bg-[#151a24] border border-[#232a36] text-white font-semibold">{children}</th>,
            td: ({ children }) => <td className="px-3 py-2 border border-[#232a36] text-[#c8d2e2]">{children}</td>,
            hr: () => <hr className="border-[#232a36] my-3" />,
          }}
        >
          {displayMarkdown}
        </ReactMarkdown>
      </div>

      <div className="px-4 py-2.5 bg-[#0e121a] border-t border-[#232a36] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8b95a7]">
        <span>
          Rendered safely with raw HTML disabled
          {current.truncated ? " · Preview truncated to 32 KB" : ""}
        </span>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-medium cursor-pointer"
          >
            {expanded ? (
              <>
                Show less <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Read full {current.filename} <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

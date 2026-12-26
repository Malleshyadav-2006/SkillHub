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
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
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
    <div className="comic-card overflow-hidden bg-white">
      <div className="px-4 py-3 bg-[#F4F6EE] border-b-2 border-[#111114] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="h-7 w-7 rounded-lg bg-[#A9DCFF] border-2 border-[#111114] flex items-center justify-center">
            <BookOpen className="h-3.5 w-3.5 text-[#111114] stroke-[2.5]" />
          </div>
          <span className="text-xs font-extrabold text-[#111114]">Documentation</span>
          <div className="flex items-center gap-1 ml-1">
            {docs.map((doc, idx) => (
              <button
                key={doc.filename}
                type="button"
                onClick={() => {
                  setActiveIdx(idx);
                  setExpanded(false);
                }}
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono-code font-bold border-2 transition cursor-pointer ${
                  idx === activeIdx
                    ? "bg-[#C8FA2E] border-[#111114] text-[#111114]"
                    : "bg-white border-[#111114]/30 text-[#585d6b] hover:border-[#111114] hover:text-[#111114]"
                }`}
              >
                {doc.filename}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-bold text-[#585d6b]">
          {commitSha && <span className="font-mono-code hidden sm:inline">pinned @{commitSha.slice(0, 8)}</span>}
          {current.source_url && (
            <a
              href={current.source_url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex items-center gap-1 text-[#111114] underline decoration-2 decoration-[#C8FA2E] underline-offset-4"
            >
              Open on GitHub <ExternalLink className="h-3 w-3 stroke-[2.5]" />
            </a>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 text-sm text-[#26272e] leading-relaxed space-y-3 overflow-x-auto">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            h1: ({ children }) => <h1 className="text-xl sm:text-2xl font-extrabold text-[#111114] pb-2 border-b-2 border-[#111114] mt-2">{children}</h1>,
            h2: ({ children }) => <h2 className="text-lg font-extrabold text-[#111114] pt-3 pb-1 border-b border-[#111114]/20">{children}</h2>,
            h3: ({ children }) => <h3 className="text-base font-bold text-[#111114] pt-2">{children}</h3>,
            h4: ({ children }) => <h4 className="text-sm font-bold text-[#111114] pt-1">{children}</h4>,
            p: ({ children }) => <p className="text-sm text-[#26272e] font-medium leading-relaxed">{children}</p>,
            ul: ({ children }) => <ul className="list-disc pl-5 space-y-1 text-sm text-[#26272e] font-medium">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1 text-sm text-[#26272e] font-medium">{children}</ol>,
            blockquote: ({ children }) => (
              <blockquote className="border-l-4 border-[#111114] bg-[#F4F6EE] pl-3.5 py-2 pr-3 rounded-r-xl text-[#3a3e49] italic">{children}</blockquote>
            ),
            code: ({ className, children }) => {
              const isBlock = Boolean(className?.includes("language-"));
              if (isBlock) {
                return <code className="block font-mono-code text-xs text-[#EFFFAD] whitespace-pre overflow-x-auto">{children}</code>;
              }
              return (
                <code className="font-mono-code text-[12px] font-semibold px-1.5 py-0.5 rounded-md bg-[#F4F6EE] border border-[#111114]/25 text-[#111114]">
                  {children}
                </code>
              );
            },
            pre: ({ children }) => (
              <pre className="bg-[#111114] border-2 border-[#111114] rounded-2xl p-4 overflow-x-auto my-2">{children}</pre>
            ),
            a: ({ href, children }) => {
              const safe = resolveSafeUrl(href, source, sourceId, commitSha);
              if (!safe) return <span>{children}</span>;
              return (
                <a
                  href={safe}
                  target={safe.startsWith("#") ? undefined : "_blank"}
                  rel={safe.startsWith("#") ? undefined : "noopener noreferrer nofollow"}
                  className="font-bold text-[#111114] underline decoration-2 decoration-[#C8FA2E] underline-offset-2 hover:bg-[#EFFFAD]"
                >
                  {children}
                </a>
              );
            },
            img: ({ src, alt }) => {
              const safe = resolveImageUrl(typeof src === "string" ? src : undefined, source, sourceId, commitSha);
              if (!safe) return null;
              // eslint-disable-next-line @next/next/no-img-element
              return <img src={safe} alt={alt || ""} loading="lazy" className="max-w-full rounded-xl border-2 border-[#111114] my-2" />;
            },
            table: ({ children }) => (
              <div className="overflow-x-auto my-2">
                <table className="w-full text-left text-xs border-2 border-[#111114] border-collapse">{children}</table>
              </div>
            ),
            th: ({ children }) => <th className="px-3 py-2 bg-[#F4F6EE] border border-[#111114] text-[#111114] font-extrabold">{children}</th>,
            td: ({ children }) => <td className="px-3 py-2 border border-[#111114]/40 text-[#26272e] font-medium">{children}</td>,
            hr: () => <hr className="border-[#111114]/20 my-3" />,
          }}
        >
          {displayMarkdown}
        </ReactMarkdown>
      </div>

      <div className="px-4 py-3 bg-[#FAFBF6] border-t-2 border-[#111114] flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#585d6b]">
        <span>
          Rendered safely with raw HTML disabled
          {current.truncated ? " · Preview truncated to 32 KB" : ""}
        </span>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white border-2 border-[#111114] hover:bg-[#C8FA2E] text-[#111114] font-extrabold cursor-pointer transition"
          >
            {expanded ? (
              <>
                Show less <ChevronUp className="h-3.5 w-3.5 stroke-[2.5]" />
              </>
            ) : (
              <>
                Read full {current.filename} <ChevronDown className="h-3.5 w-3.5 stroke-[2.5]" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

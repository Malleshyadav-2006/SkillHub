import { Lock, MessageSquareReply, Scale, ShieldCheck } from "lucide-react";
import { ARTWORK } from "@/lib/artwork";

export default function MethodologyPage() {
  return (
    <div className="space-y-7 max-w-4xl mx-auto animate-fade-in">
      <div className="comic-card lime-hero-surface p-6 sm:p-8 grid sm:grid-cols-12 gap-5 items-center">
        <div className="sm:col-span-8 space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border-2 border-[#111114] text-[11px] font-mono-code font-extrabold">
            Ruleset v1.1.0
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111114]">
            Methodology &amp; <span className="marker-white">limits</span>
          </h1>
          <p className="text-sm sm:text-base font-medium text-[#1b1e24] leading-relaxed">
            SkillHub reports automated static signals and benchmark measurements — never absolute verdicts or guarantees.
          </p>
        </div>
        <div className="sm:col-span-4">
          <div className="art-frame aspect-[4/3] bg-[#AAF3CA] shadow-[4px_4px_0_#111114]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ARTWORK.security.src} alt={ARTWORK.security.alt} className="h-full w-full object-cover" />
          </div>
        </div>
      </div>

      <section className="comic-card p-6 space-y-3 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] flex items-center justify-center">
            <ShieldCheck className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">1. Safety scoring (0–100)</h2>
        </div>
        <p className="text-sm font-medium text-[#26272e] leading-relaxed">
          Every version is pinned to one exact commit SHA and extracted safely without executing code. Ruleset v1.1 skips
          code-only penalties inside <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">tests/</code>,{" "}
          <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">docs/</code>, and non-
          <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">SKILL.md</code>{" "}
          Markdown files while keeping <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">agent.*</code>{" "}
          prompt-injection checks active everywhere.
        </p>
        <pre className="text-xs font-mono-code bg-[#111114] border-2 border-[#111114] rounded-2xl p-4 text-[#C8FA2E] overflow-x-auto leading-relaxed">{`start = 100
penalties (capped per rule):
  critical: 60 (cap 60)   # exfil, curl|sh, prompt injection
  high:     25 (cap 50)   # .env reads, hardcoded keys, eval/exec
  medium:    8 (cap 24)   # shell commands, runtime installs
  low:       2 (cap  6)   # env enumeration, outbound HTTP
  info:      0

grade:
  red    -> any critical finding OR score < 50
  yellow -> any high finding     OR score < 80
  green  -> otherwise`}</pre>
      </section>

      <section className="comic-card p-6 space-y-3 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#A9DCFF] border-2 border-[#111114] flex items-center justify-center">
            <Scale className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">2. Performance &amp; baseline lift</h2>
        </div>
        <p className="text-sm font-medium text-[#26272e] leading-relaxed">
          Each task runs 3 times <strong>with the skill</strong> and 3 times <strong>without it (baseline)</strong> using the same model and agent.
          A high pass rate with zero lift adds no value, so lift is shown prominently alongside confidence.
        </p>
        <pre className="text-xs font-mono-code bg-[#111114] border-2 border-[#111114] rounded-2xl p-4 text-[#A9DCFF] overflow-x-auto leading-relaxed">{`lift(area)  = pass_rate(area) - baseline_rate(area)
consistency = share of tasks whose 3 runs agree
confidence:
  low    -> < 5 tasks in area, or generated tests only
  medium -> 5–15 tasks, or author tests
  high   -> > 15 tasks and verified/author tests, model stated`}</pre>
      </section>

      <section className="comic-card p-6 space-y-3 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#FFE14D] border-2 border-[#111114] flex items-center justify-center">
            <Lock className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">3. Handling untrusted code &amp; prompt injection</h2>
        </div>
        <ul className="list-disc pl-5 text-sm font-medium text-[#26272e] space-y-2 leading-relaxed">
          <li>
            Archives are size-capped, entry-capped, expansion-ratio checked, and reject symlinks, absolute paths, and{" "}
            <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">..</code> traversal.
          </li>
          <li>
            README previews render with raw HTML disabled and block unsafe URL schemes (
            <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">javascript:</code>,{" "}
            <code className="font-mono-code font-bold bg-[#F4F6EE] px-1.5 py-0.5 rounded border border-[#111114]/25">data:</code>).
          </li>
          <li>Skill text passed to summarizers/judges is wrapped inside explicit untrusted-data boundaries and validated against strict JSON schemas.</li>
        </ul>
      </section>

      <section className="comic-card p-6 space-y-2 bg-white">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#FFC6E3] border-2 border-[#111114] flex items-center justify-center">
            <MessageSquareReply className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h2 className="text-lg font-extrabold text-[#111114]">4. Disputes &amp; right of reply</h2>
        </div>
        <p className="text-sm font-medium text-[#26272e] leading-relaxed">
          We never label a skill &ldquo;malicious&rdquo; or &ldquo;scam&rdquo; without human review. Authors can post public replies directly under any finding,
          verify ownership via repo file or GitHub OAuth, fix flagged lines, and let the autonomous drift scanner re-scan the new commit SHA.
        </p>
      </section>
    </div>
  );
}

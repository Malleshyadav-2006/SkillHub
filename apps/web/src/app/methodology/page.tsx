import { ShieldCheck, Scale, Lock, MessageSquareReply } from "lucide-react";

export default function MethodologyPage() {
  return (
    <div className="space-y-8 max-w-3xl animate-fade-in">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#101622] border border-[#222d40] text-[11px] font-mono-code text-sky-300">
          Ruleset v1.1.0
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">Methodology &amp; limits</h1>
        <p className="text-sm sm:text-base text-[#95a4ba] leading-relaxed">
          SkillHub reports automated static signals and benchmark measurements — never absolute verdicts or guarantees.
        </p>
      </div>

      <section className="surface-card p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-white font-semibold">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg">1. Safety scoring (0–100)</h2>
        </div>
        <p className="text-sm text-[#b6c2d2] leading-relaxed">
          Every version is pinned to one exact commit SHA and extracted safely without executing code. Ruleset v1.1 skips
          code-only penalties inside <code className="font-mono-code text-sky-300">tests/</code>,{" "}
          <code className="font-mono-code text-sky-300">docs/</code>, and non-<code className="font-mono-code text-sky-300">SKILL.md</code>{" "}
          Markdown files while keeping <code className="font-mono-code text-sky-300">agent.*</code> prompt-injection checks active everywhere.
        </p>
        <pre className="text-xs font-mono-code bg-[#070a0f] border border-[#1d2534] rounded-xl p-4 text-sky-200 overflow-x-auto leading-relaxed">{`start = 100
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

      <section className="surface-card p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-white font-semibold">
          <Scale className="h-5 w-5 text-sky-400" />
          <h2 className="text-lg">2. Performance &amp; baseline lift</h2>
        </div>
        <p className="text-sm text-[#b6c2d2] leading-relaxed">
          Each task runs 3 times <strong>with the skill</strong> and 3 times <strong>without it (baseline)</strong> using the same model and agent.
          A high pass rate with zero lift adds no value, so lift is shown prominently alongside confidence.
        </p>
        <pre className="text-xs font-mono-code bg-[#070a0f] border border-[#1d2534] rounded-xl p-4 text-emerald-200 overflow-x-auto leading-relaxed">{`lift(area)  = pass_rate(area) - baseline_rate(area)
consistency = share of tasks whose 3 runs agree
confidence:
  low    -> < 5 tasks in area, or generated tests only
  medium -> 5–15 tasks, or author tests
  high   -> > 15 tasks and verified/author tests, model stated`}</pre>
      </section>

      <section className="surface-card p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-white font-semibold">
          <Lock className="h-5 w-5 text-amber-400" />
          <h2 className="text-lg">3. Handling untrusted code &amp; prompt injection</h2>
        </div>
        <ul className="list-disc pl-5 text-sm text-[#b6c2d2] space-y-2 leading-relaxed">
          <li>Archives are size-capped, entry-capped, expansion-ratio checked, and reject symlinks, absolute paths, and <code className="font-mono-code text-sky-300">..</code> traversal.</li>
          <li>README previews render with raw HTML disabled and block unsafe URL schemes (<code className="font-mono-code text-sky-300">javascript:</code>, <code className="font-mono-code text-sky-300">data:</code>).</li>
          <li>Skill text passed to summarizers/judges is wrapped inside explicit untrusted-data boundaries and validated against strict JSON schemas.</li>
        </ul>
      </section>

      <section className="surface-card p-6 space-y-2">
        <div className="flex items-center gap-2.5 text-white font-semibold">
          <MessageSquareReply className="h-5 w-5 text-sky-300" />
          <h2 className="text-lg">4. Disputes &amp; right of reply</h2>
        </div>
        <p className="text-sm text-[#b6c2d2] leading-relaxed">
          We never label a skill &ldquo;malicious&rdquo; or &ldquo;scam&rdquo; without human review. Authors can post public replies directly under any finding,
          verify ownership via repo file or GitHub OAuth, fix flagged lines, and let the autonomous drift scanner re-scan the new commit SHA.
        </p>
      </section>
    </div>
  );
}

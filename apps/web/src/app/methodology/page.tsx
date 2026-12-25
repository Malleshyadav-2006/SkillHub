export default function MethodologyPage() {
  return (
    <div className="space-y-8 max-w-3xl">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-white">Methodology &amp; limits</h1>
        <p className="text-sm text-[#9aa5b6]">
          SkillHub reports automated static signals and benchmark measurements — never absolute verdicts or guarantees.
        </p>
      </div>

      <section className="surface-card p-6 space-y-3">
        <h2 className="text-lg font-semibold text-white">1. Safety scoring (0–100)</h2>
        <p className="text-sm text-[#c8d0dc]">
          Every version is tied to one exact commit SHA and extracted safely without executing code. Static checks cover secrets,
          credential access, exfiltration, dangerous execution, persistence, supply chain, obfuscation, and agent prompt-injection patterns.
        </p>
        <pre className="text-xs font-mono-code bg-[#090b0f] border border-[#232a36] rounded-lg p-4 text-sky-200 overflow-x-auto">{`start = 100
penalties (capped per rule):
  critical: 60 (cap 60)
  high:     25 (cap 50)
  medium:    8 (cap 24)
  low:       2 (cap  6)
  info:      0

grade:
  red    -> any critical finding OR score < 50
  yellow -> any high finding     OR score < 80
  green  -> otherwise`}</pre>
      </section>

      <section className="surface-card p-6 space-y-3">
        <h2 className="text-lg font-semibold text-white">2. Performance &amp; baseline lift</h2>
        <p className="text-sm text-[#c8d0dc]">
          Each task runs 3 times <strong>with the skill</strong> and 3 times <strong>without it (baseline)</strong> using the same model and agent.
          A high pass rate with zero lift adds no value, so lift is shown prominently alongside confidence.
        </p>
        <pre className="text-xs font-mono-code bg-[#090b0f] border border-[#232a36] rounded-lg p-4 text-emerald-200 overflow-x-auto">{`lift(area)  = pass_rate(area) - baseline_rate(area)
consistency = share of tasks whose 3 runs agree
confidence:
  low    -> < 5 tasks in area, or generated tests only
  medium -> 5–15 tasks, or author tests
  high   -> > 15 tasks and verified/author tests, model stated`}</pre>
      </section>

      <section className="surface-card p-6 space-y-3">
        <h2 className="text-lg font-semibold text-white">3. Handling untrusted code &amp; prompt injection</h2>
        <ul className="list-disc pl-5 text-sm text-[#c8d0dc] space-y-1.5">
          <li>Archives are size-capped, entry-capped, expansion-ratio checked, and reject symlinks, absolute paths, and <code>..</code> traversal.</li>
          <li>Dockerized scanning runs with <code>--network none</code>, read-only root FS, dropped capabilities, non-root UID, and memory/CPU caps.</li>
          <li>Skill text passed to summarizers/judges is wrapped inside explicit untrusted-data boundaries, validated against JSON schemas, and never triggers side-effect actions.</li>
        </ul>
      </section>

      <section className="surface-card p-6 space-y-2">
        <h2 className="text-lg font-semibold text-white">4. Disputes &amp; right of reply</h2>
        <p className="text-sm text-[#c8d0dc]">
          We never label a skill &ldquo;malicious&rdquo; or &ldquo;scam&rdquo; without human review. Authors can post public replies directly under any finding,
          verify ownership via repo file or GitHub OAuth, fix flagged lines, and trigger a pinned re-scan.
        </p>
      </section>
    </div>
  );
}

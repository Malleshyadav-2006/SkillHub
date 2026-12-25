import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-[#232a36] mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8b95a7]">
        <div>
          <p className="text-[#c8d0dc] font-medium">SkillHub — Automated signals, never verdicts.</p>
          <p className="mt-1">
            We do not re-host author code; installs pin the exact scanned commit SHA and verify tree hashes.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/methodology" className="hover:text-white transition">
            Methodology
          </Link>
          <Link href="/submit#takedown" className="hover:text-white transition">
            Takedown / Opt-out
          </Link>
          <Link href="/author" className="hover:text-white transition">
            Claim a Skill
          </Link>
        </div>
      </div>
    </footer>
  );
}

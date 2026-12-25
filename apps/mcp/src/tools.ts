import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SkillHubApiClient, SkillSummary } from "./api.js";

export interface LockfileEntry {
  skill_id: string;
  name: string;
  pinned_sha: string;
  safety_grade: string | null;
  tree_hash: string | null;
}

export function formatSkillBrief(item: SkillSummary) {
  const ver = item.version;
  return {
    id: item.id,
    name: item.name,
    source_id: item.source_id,
    kind: item.kind,
    safety_grade: ver?.safety_grade ?? "unscanned",
    safety_score: ver?.safety_score ?? null,
    permissions: ver?.permission_labels ?? [],
    summary: ver?.summary ?? item.description,
    performance: {
      overall_pass_pct: ver?.performance.overall ?? null,
      overall_lift_pct: ver?.performance.overall_lift ?? null,
      confidence: ver?.performance.confidence ?? "untested",
      tested_with: ver?.performance.tested_with ?? "not yet evaluated",
      areas: ver?.performance.areas ?? {},
    },
    pinned_sha: ver?.commit_sha ?? null,
  };
}

export function buildInstallPlan(report: SkillSummary) {
  const ver = report.version;
  const grade = ver?.safety_grade ?? "red";
  const blocked = grade === "red";
  const sha = ver?.commit_sha ?? "UNKNOWN";
  const treeHash = ver?.tree_hash ?? "UNKNOWN";

  if (blocked) {
    return {
      allowed_by_default: false,
      requires_user_approval: true,
      auto_install: false,
      safety_grade: grade,
      safety_score: ver?.safety_score ?? null,
      warning:
        "SkillHub flagged this version as RED grade. Do NOT recommend or install it unless the user explicitly inspects every finding and overrides the block.",
      steps: [],
    };
  }

  const allowFlag = grade === "yellow" ? " --allow-grade yellow" : "";
  return {
    allowed_by_default: true,
    requires_user_approval: true,
    auto_install: false,
    safety_grade: grade,
    safety_score: ver?.safety_score ?? null,
    permissions: ver?.permission_labels ?? [],
    pinned_sha: sha,
    expected_tree_hash: treeHash,
    tested_with: ver?.performance.tested_with ?? "not yet evaluated",
    confidence: ver?.performance.confidence ?? "untested",
    prompt_for_user: `Approve installing ${report.name} (${report.source_id}) pinned at commit ${sha.slice(0, 12)}? Grade: ${grade.toUpperCase()} (${ver?.safety_score ?? "?"}/100). Permissions: ${(ver?.permission_labels ?? []).join(", ") || "none"}.`,
    steps: [
      `Review findings with: skillhub info ${report.name}`,
      `After explicit user approval, run: skillhub install ${report.name}${allowFlag}`,
      `CLI downloads commit ${sha} from ${report.install.source} and verifies SHA-256 tree_hash ${treeHash.slice(0, 16)}...`,
    ],
  };
}

export async function auditInstalledSkills(client: SkillHubApiClient, lockfilePath?: string) {
  const path = resolve(lockfilePath || ".skillhub/lock.json");
  if (!existsSync(path)) {
    return { lockfile: path, installed_count: 0, results: [], message: "No .skillhub/lock.json found." };
  }
  const parsed = JSON.parse(readFileSync(path, "utf-8")) as { skills?: Record<string, LockfileEntry> };
  const entries = Object.values(parsed.skills ?? {});
  const results = [];
  for (const entry of entries) {
    const latest = await client.getSkillReport(entry.skill_id);
    const latestGrade = latest.version?.safety_grade ?? "unscanned";
    const latestSha = latest.version?.commit_sha ?? null;
    let status = "ok";
    if (latestGrade === "red") status = "alert_red";
    else if (entry.safety_grade === "green" && latestGrade === "yellow") status = "regression_yellow";
    else if (latestSha && latestSha !== entry.pinned_sha) status = "update_available";
    results.push({
      name: entry.name,
      status,
      installed_sha: entry.pinned_sha,
      installed_grade: entry.safety_grade,
      latest_sha: latestSha,
      latest_grade: latestGrade,
      confidence: latest.version?.performance.confidence ?? "untested",
      tested_with: latest.version?.performance.tested_with ?? "not yet evaluated",
    });
  }
  return { lockfile: path, installed_count: results.length, results };
}

import type { RegistryStats, SkillCardData, SkillDetail } from "./types";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      msg = err?.error?.message || msg;
    } catch {
      // keep fallback
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function searchSkills(params: {
  q?: string;
  kind?: string;
  min_safety?: string;
  area?: string;
  license?: string;
  sort?: string;
  limit?: number;
}): Promise<{ items: SkillCardData[]; total: number }> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return fetchJson(`/v1/skills?${qs.toString()}`);
}

export async function getSkillDetail(id: string): Promise<SkillDetail> {
  return fetchJson(`/v1/skills/${encodeURIComponent(id)}`);
}

export async function getStats(): Promise<RegistryStats> {
  return fetchJson("/v1/stats");
}

export async function submitRepo(body: { source: string; source_id: string; kind: string; notes?: string }) {
  return fetchJson<{ accepted: boolean; deduplicated: boolean; message: string; job_id: number | null }>("/v1/submit", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function submitClaim(body: {
  skill_id: string;
  github_username: string;
  contact_email?: string;
  verification_method: "repo_file" | "github_oauth";
  notes?: string;
}) {
  return fetchJson<{ claim: { verification_token: string; id: string }; instructions: string }>("/v1/claim", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function submitTakedown(body: {
  source_id: string;
  requester_name: string;
  requester_email: string;
  reason: string;
}) {
  return fetchJson<{ takedown: { id: string; status: string }; message: string }>("/v1/takedown", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function postFindingReply(findingId: string, body: { author_handle: string; body: string }) {
  return fetchJson<{ reply: { id: string; author_handle: string; body: string; created_at: string } }>(
    `/v1/findings/${encodeURIComponent(findingId)}/replies`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

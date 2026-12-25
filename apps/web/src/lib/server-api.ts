import type { RegistryStats, SkillCardData, SkillDetail, SkillReadmeResponse } from "./types";
import { API_BASE_URL } from "./api";

type ApiBinding = {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
};

async function getApiBinding(): Promise<ApiBinding | null> {
  try {
    const cfWorkers = (await import("cloudflare:workers")) as { env?: { API?: ApiBinding } };
    return cfWorkers.env?.API ?? null;
  } catch {
    return null;
  }
}

async function serverFetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init?.body ? { "Content-Type": "application/json" } : {}),
  };

  const binding = await getApiBinding();
  const res = binding
    ? await binding.fetch(new Request(`https://skillhub-api.internal${path}`, { ...init, headers }))
    : await fetch(`${API_BASE_URL}${path}`, { ...init, cache: "no-store", headers });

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
  category?: string;
  area?: string;
  license?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}): Promise<{ items: SkillCardData[]; total: number; limit?: number; offset?: number }> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return serverFetchJson(`/v1/skills?${qs.toString()}`);
}

export async function getSkillDetail(id: string): Promise<SkillDetail> {
  return serverFetchJson(`/v1/skills/${encodeURIComponent(id)}`);
}

export async function getSkillReadme(id: string): Promise<SkillReadmeResponse> {
  return serverFetchJson(`/v1/skills/${encodeURIComponent(id)}/readme`);
}

export async function getStats(): Promise<RegistryStats> {
  return serverFetchJson("/v1/stats");
}

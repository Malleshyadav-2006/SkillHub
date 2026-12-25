"use client";

import { useState } from "react";
import { API_BASE_URL } from "@/lib/api";

interface AdminJob {
  id: number;
  type: string;
  state: string;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  dedupe_key: string | null;
}

interface TakedownRow {
  id: string;
  source_id: string;
  requester_name: string;
  reason: string;
  status: string;
}

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [takedowns, setTakedowns] = useState<TakedownRow[]>([]);
  const [status, setStatus] = useState<string>("");

  const headers = () => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

  const loadAll = async () => {
    setStatus("Loading...");
    try {
      const [jRes, tRes] = await Promise.all([
        fetch(`${API_BASE_URL}/v1/admin/jobs?limit=50`, { headers: headers() }),
        fetch(`${API_BASE_URL}/v1/admin/takedowns`, { headers: headers() }),
      ]);
      if (!jRes.ok) throw new Error(`Auth failed (${jRes.status})`);
      const jobsData = (await jRes.json()) as { items?: AdminJob[] };
      const tdData = (await tRes.json()) as { items?: TakedownRow[] };
      setJobs(jobsData.items || []);
      setTakedowns(tdData.items || []);
      setStatus("Loaded");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed");
    }
  };

  const retryDead = async () => {
    const res = await fetch(`${API_BASE_URL}/v1/admin/jobs/retry`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as { requeued?: number };
    setStatus(`Requeued ${data.requeued ?? 0} failed/dead job(s).`);
    await loadAll();
  };

  const requeueOutdated = async () => {
    const res = await fetch(`${API_BASE_URL}/v1/admin/requeue-outdated`, {
      method: "POST",
      headers: headers(),
    });
    const data = (await res.json()) as { requeued?: number; ruleset_version?: string };
    setStatus(`Requeued ${data.requeued ?? 0} version(s) for ruleset ${data.ruleset_version}.`);
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-white">Operations console</h1>
        <p className="text-xs text-[#8b95a7]">Protected by <code>ADMIN_API_TOKEN</code>. Token stays in memory only.</p>
      </div>

      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste ADMIN_API_TOKEN..."
          className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-[#090b0f] border border-[#2a3342] text-xs font-mono-code text-white"
        />
        <button onClick={loadAll} className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#041019] text-xs font-semibold cursor-pointer">
          Load queue &amp; takedowns
        </button>
        <button onClick={retryDead} className="px-3.5 py-2 rounded-lg bg-[#171c26] border border-[#2a3342] text-xs text-white cursor-pointer">
          Retry dead jobs
        </button>
        <button onClick={requeueOutdated} className="px-3.5 py-2 rounded-lg bg-[#171c26] border border-[#2a3342] text-xs text-white cursor-pointer">
          Requeue outdated versions
        </button>
        {status && <span className="text-xs text-sky-300 font-mono-code">{status}</span>}
      </div>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-white">Recent jobs ({jobs.length})</h2>
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-left text-xs font-mono-code">
            <thead className="bg-[#151a24] text-[#8b95a7] border-b border-[#232a36]">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">State</th>
                <th className="px-3 py-2">Attempts</th>
                <th className="px-3 py-2">Error / Dedupe</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-b border-[#1d232e] last:border-0">
                  <td className="px-3 py-2 text-[#8b95a7]">{j.id}</td>
                  <td className="px-3 py-2 text-sky-300">{j.type}</td>
                  <td className="px-3 py-2 text-white">{j.state}</td>
                  <td className="px-3 py-2">{j.attempts}/{j.max_attempts}</td>
                  <td className="px-3 py-2 text-[#9aa5b6] truncate max-w-md">{j.last_error || j.dedupe_key || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-white">Takedown requests ({takedowns.length})</h2>
        <div className="surface-card p-4 space-y-2 text-xs">
          {takedowns.length === 0 ? (
            <p className="text-[#8b95a7]">No takedown requests loaded.</p>
          ) : (
            takedowns.map((t) => (
              <div key={t.id} className="border-b border-[#1d232e] pb-2 last:border-0">
                <div className="font-mono-code text-sky-300">
                  {t.source_id} <span className="text-amber-300">[{t.status}]</span>
                </div>
                <div className="text-[#c8d0dc] mt-0.5">{t.reason}</div>
                <div className="text-[#8b95a7]">By {t.requester_name}</div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

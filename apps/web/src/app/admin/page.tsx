"use client";

import { useState } from "react";
import { RefreshCw, Shield } from "lucide-react";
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

  const backfillCategories = async () => {
    const res = await fetch(`${API_BASE_URL}/v1/admin/backfill-categories`, {
      method: "POST",
      headers: headers(),
    });
    const data = (await res.json()) as { updated?: number };
    setStatus(`Re-categorized ${data.updated ?? 0} skill(s).`);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <Shield className="h-6 w-6 text-sky-400" />
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Operations console</h1>
        </div>
        <p className="text-xs text-[#7f8ca0]">
          Protected by <code className="font-mono-code text-sky-300">ADMIN_API_TOKEN</code>. Token stays in memory only.
        </p>
      </div>

      <div className="surface-card p-4 sm:p-5 flex flex-wrap items-center gap-2.5">
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste ADMIN_API_TOKEN..."
          className="flex-1 min-w-[220px] px-3.5 py-2 rounded-xl bg-[#070a0f] border border-[#243044] text-xs font-mono-code text-white focus:outline-none focus:border-sky-400"
        />
        <button onClick={loadAll} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#04111b] text-xs font-semibold cursor-pointer">
          <RefreshCw className="h-3.5 w-3.5" /> Load
        </button>
        <button onClick={retryDead} className="px-3.5 py-2 rounded-xl bg-[#151d2c] hover:bg-[#1e293d] border border-[#29364c] text-xs text-white cursor-pointer">
          Retry dead jobs
        </button>
        <button onClick={requeueOutdated} className="px-3.5 py-2 rounded-xl bg-[#151d2c] hover:bg-[#1e293d] border border-[#29364c] text-xs text-white cursor-pointer">
          Requeue outdated
        </button>
        <button onClick={backfillCategories} className="px-3.5 py-2 rounded-xl bg-[#151d2c] hover:bg-[#1e293d] border border-[#29364c] text-xs text-white cursor-pointer">
          Backfill categories
        </button>
        {status && <span className="text-xs text-sky-300 font-mono-code">{status}</span>}
      </div>

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-white">Recent jobs ({jobs.length})</h2>
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-left text-xs font-mono-code">
            <thead className="bg-[#111722] text-[#7f8ca0] border-b border-[#1e2633]">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5">Attempts</th>
                <th className="px-4 py-2.5">Error / Dedupe</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#6e7d94]">
                    Enter your admin token and click Load to inspect queue jobs.
                  </td>
                </tr>
              ) : (
                jobs.map((j) => (
                  <tr key={j.id} className="border-b border-[#18202d] last:border-0 hover:bg-[#111722]/60">
                    <td className="px-4 py-2.5 text-[#7f8ca0]">{j.id}</td>
                    <td className="px-4 py-2.5 text-sky-300">{j.type}</td>
                    <td className="px-4 py-2.5 text-white">{j.state}</td>
                    <td className="px-4 py-2.5">{j.attempts}/{j.max_attempts}</td>
                    <td className="px-4 py-2.5 text-[#9aa7bc] truncate max-w-md">{j.last_error || j.dedupe_key || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-sm font-semibold text-white">Takedown requests ({takedowns.length})</h2>
        <div className="surface-card p-5 space-y-2.5 text-xs">
          {takedowns.length === 0 ? (
            <p className="text-[#7f8ca0]">No takedown requests loaded.</p>
          ) : (
            takedowns.map((t) => (
              <div key={t.id} className="border-b border-[#18202d] pb-2.5 last:border-0">
                <div className="font-mono-code text-sky-300">
                  {t.source_id} <span className="text-amber-300">[{t.status}]</span>
                </div>
                <div className="text-[#c8d2e2] mt-0.5">{t.reason}</div>
                <div className="text-[#7f8ca0]">By {t.requester_name}</div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

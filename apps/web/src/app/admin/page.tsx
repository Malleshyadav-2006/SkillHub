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
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#C8FA2E] border-2 border-[#111114] shadow-[3px_3px_0_#111114] flex items-center justify-center">
            <Shield className="h-5 w-5 text-[#111114] stroke-[2.5]" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111114]">Operations console</h1>
        </div>
        <p className="text-xs font-medium text-[#585d6b]">
          Protected by <code className="font-mono-code font-bold bg-[#EFFFAD] px-1.5 py-0.5 rounded border border-[#111114]/30 text-[#111114]">ADMIN_API_TOKEN</code>. Token stays in memory only.
        </p>
      </div>

      <div className="comic-card p-4 sm:p-5 flex flex-wrap items-center gap-2.5 bg-white">
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Paste ADMIN_API_TOKEN..."
          className="flex-1 min-w-[220px] px-3.5 py-2.5 rounded-xl bg-[#FAFBF6] border-2 border-[#111114] text-xs font-mono-code font-bold text-[#111114] focus:outline-none focus:ring-2 focus:ring-[#C8FA2E]"
        />
        <button onClick={loadAll} className="inline-flex items-center gap-1.5 px-4 py-2 comic-btn-lime text-xs cursor-pointer">
          <RefreshCw className="h-3.5 w-3.5 stroke-[2.5]" /> Load
        </button>
        <button onClick={retryDead} className="px-3.5 py-2 comic-btn-white text-xs cursor-pointer">
          Retry dead jobs
        </button>
        <button onClick={requeueOutdated} className="px-3.5 py-2 comic-btn-white text-xs cursor-pointer">
          Requeue outdated
        </button>
        <button onClick={backfillCategories} className="px-3.5 py-2 comic-btn-white text-xs cursor-pointer">
          Backfill categories
        </button>
        {status && (
          <span className="text-xs font-mono-code font-extrabold px-2.5 py-1 rounded-full bg-[#A9DCFF] border-2 border-[#111114]">
            {status}
          </span>
        )}
      </div>

      <section className="space-y-2.5">
        <h2 className="text-sm font-extrabold text-[#111114]">Recent jobs ({jobs.length})</h2>
        <div className="comic-card overflow-x-auto bg-white">
          <table className="w-full text-left text-xs font-mono-code">
            <thead className="bg-[#F4F6EE] text-[#111114] border-b-2 border-[#111114] font-extrabold">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">State</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Error / Dedupe</th>
              </tr>
            </thead>
            <tbody className="tabular-nums font-medium">
              {jobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#585d6b]">
                    Enter your admin token and click Load to inspect queue jobs.
                  </td>
                </tr>
              ) : (
                jobs.map((j) => (
                  <tr key={j.id} className="border-b border-[#111114]/15 last:border-0 hover:bg-[#FAFBF6]">
                    <td className="px-4 py-2.5 text-[#585d6b]">{j.id}</td>
                    <td className="px-4 py-2.5 font-bold text-[#111114]">{j.type}</td>
                    <td className="px-4 py-2.5 font-extrabold text-[#111114]">{j.state}</td>
                    <td className="px-4 py-2.5">{j.attempts}/{j.max_attempts}</td>
                    <td className="px-4 py-2.5 text-[#585d6b] truncate max-w-md">{j.last_error || j.dedupe_key || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2.5">
        <h2 className="text-sm font-extrabold text-[#111114]">Takedown requests ({takedowns.length})</h2>
        <div className="comic-card p-5 space-y-2.5 text-xs bg-white">
          {takedowns.length === 0 ? (
            <p className="font-medium text-[#585d6b]">No takedown requests loaded.</p>
          ) : (
            takedowns.map((t) => (
              <div key={t.id} className="border-b border-[#111114]/15 pb-2.5 last:border-0">
                <div className="font-mono-code font-bold text-[#111114]">
                  {t.source_id}{" "}
                  <span className="px-2 py-0.5 rounded-full bg-[#FFE14D] border border-[#111114] text-[10px]">{t.status}</span>
                </div>
                <div className="text-[#26272e] font-medium mt-1">{t.reason}</div>
                <div className="text-[#585d6b]">By {t.requester_name}</div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

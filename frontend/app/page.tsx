"use client";

import { useEffect, useState, useCallback } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface RiskRule {
  id: string;
  symbol: string;
  condition_type: string;
  threshold_value: number;
  window_minutes: number;
  is_active: boolean;
}

interface Incident {
  id: string;
  symbol: string;
  trigger_price: number;
  severity: string;
  status: string;
  detection_latency_ms: number | null;
  ai_summary: string | null;
  analysis_source: "AI" | "FALLBACK";
  created_at: string;
}

export default function Dashboard() {
  const [rules, setRules] = useState<RiskRule[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [symbol, setSymbol] = useState("BTCUSDT");
  const [condition, setCondition] = useState("PRICE_ABOVE");
  const [threshold, setThreshold] = useState("1000");

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [rulesRes, incRes] = await Promise.all([
        fetch(`${API}/alerts/rules`),
        fetch(`${API}/incidents`),
      ]);
      if (!rulesRes.ok || !incRes.ok) throw new Error("Failed to fetch from API");
      setRules(await rulesRes.json());
      setIncidents(await incRes.json());
    } catch {
      setError("Could not reach FastAPI backend on localhost:8000");
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runMarketCheck() {
    setChecking(true);
    setError(null);
    try {
      const res = await fetch(`${API}/market/check`, { method: "POST" });
      if (!res.ok) throw new Error("Market check failed");
      await loadData();
    } catch {
      setError("Market check failed. Check if backend is running.");
    } finally {
      setChecking(false);
    }
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await fetch(`${API}/alerts/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symbol: symbol.trim().toUpperCase(),
          condition_type: condition,
          threshold_value: Number(threshold),
          window_minutes: 5,
        }),
      });
      if (!res.ok) throw new Error("Failed to create rule");
      await loadData();
    } catch {
      setError("Could not create rule. Check your inputs.");
    }
  }

  const openIncidents = incidents.filter((i) => i.status === "OPEN").length;
  const latencies = incidents
    .map((i) => i.detection_latency_ms)
    .filter((v): v is number => v !== null);
  const avgLatency =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;
  const aiCount = incidents.filter((i) => i.analysis_source === "AI").length;
  const aiPct =
    incidents.length > 0 ? Math.round((aiCount / incidents.length) * 100) : 0;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Market Risk Telemetry
            </h1>
            <p className="text-sm text-slate-400">
              Live Binance feeds, risk rule engine & Gemini AI incident analysis
            </p>
          </div>
          <button
            onClick={runMarketCheck}
            disabled={checking}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
          >
            {checking ? "Checking..." : "Run Market Check Now"}
          </button>
        </header>

        {error && (
          <div className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Active Rules" value={String(rules.length)} />
          <StatCard label="Open Incidents" value={String(openIncidents)} />
          <StatCard label="Avg Latency" value={`${avgLatency} ms`} />
          <StatCard label="AI Coverage" value={`${aiPct}%`} />
        </section>

        {/* Add Rule Form */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4">
            Create Risk Rule
          </h2>
          <form
            onSubmit={handleAddRule}
            className="flex flex-col sm:flex-row gap-3"
          >
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="BTCUSDT"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 outline-none"
            />
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 outline-none"
            >
              <option value="PRICE_ABOVE">PRICE_ABOVE</option>
              <option value="PRICE_BELOW">PRICE_BELOW</option>
            </select>
            <input
              type="number"
              step="any"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="Threshold"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm focus:border-emerald-500 outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-900 hover:bg-white cursor-pointer"
            >
              Add Rule
            </button>
          </form>
        </section>

        {/* Incidents Table */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Recent Incidents
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/60 text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Symbol</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium">Latency</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                  <th className="px-5 py-3 font-medium">AI Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {incidents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-8 text-center text-slate-500"
                    >
                      No incidents logged yet. Click &ldquo;Run Market Check Now&rdquo;.
                    </td>
                  </tr>
                ) : (
                  incidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-800/40">
                      <td className="px-5 py-4 font-medium">{inc.symbol}</td>
                      <td className="px-5 py-4 font-mono">
                        ${inc.trigger_price.toLocaleString()}
                      </td>
                      <td className="px-5 py-4 font-mono text-slate-300">
                        {inc.detection_latency_ms ?? "—"} ms
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            inc.analysis_source === "AI"
                              ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                              : "bg-amber-950 text-amber-300 border border-amber-800"
                          }`}
                        >
                          {inc.analysis_source}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-300 max-w-md">
                        {inc.ai_summary || "No summary recorded."}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <p className="text-xs uppercase tracking-wider text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold font-mono">{value}</p>
    </div>
  );
}
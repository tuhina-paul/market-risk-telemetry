"use client";

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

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

interface MarketStatus {
  market: string;
  is_open: boolean;
  status_label: string;
  hours: string;
  ist_time: string;
}

interface MarketQuote {
  symbol: string;
  name: string;
  market: "CRYPTO" | "INDIA";
  currency: "USD" | "INR";
  is_open: boolean;
  price: number | null;
  change_pct: number;
  as_of: string;
}

interface MarketOverview {
  markets: {
    CRYPTO: MarketStatus;
    INDIA: MarketStatus;
  };
  quotes: MarketQuote[];
}

interface ToastMsg {
  id: number;
  title: string;
  body: string;
  type: "info" | "alert" | "success";
}

export default function Dashboard() {
  const [rules, setRules] = useState<RiskRule[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [overview, setOverview] = useState<MarketOverview | null>(null);
  const [activeMarket, setActiveMarket] = useState<"CRYPTO" | "INDIA">("CRYPTO");
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [toast, setToast] = useState<ToastMsg | null>(null);

  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [symbol, setSymbol] = useState("BTCUSDT");
  const [condition, setCondition] = useState("PRICE_ABOVE");
  const [threshold, setThreshold] = useState("1000");

  const showToast = (title: string, body: string, type: ToastMsg["type"] = "info") => {
    const id = Date.now();
    setToast({ id, title, body, type });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 5500);
  };

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [rulesRes, incRes, ovRes] = await Promise.all([
        fetch(`${API}/alerts/rules`),
        fetch(`${API}/incidents`),
        fetch(`${API}/market/overview`),
      ]);
      if (!rulesRes.ok || !incRes.ok) throw new Error("Failed to reach API");
      setRules(await rulesRes.json());
      setIncidents(await incRes.json());
      if (ovRes.ok) setOverview(await ovRes.json());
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
      const data = await res.json();
      await loadData();
      if (data.triggered_count > 0) {
        showToast(
          `${data.triggered_count} Incident Triggered`,
          `Checked ${data.checked_rules} rules. Open the table to inspect Gemini AI analysis.`,
          "alert"
        );
      } else {
        showToast(
          "All Clear",
          `Checked ${data.checked_rules} active rules — no thresholds breached.`,
          "success"
        );
      }
    } catch {
      setError("Market check failed. Ensure the FastAPI server is running.");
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
      showToast("Rule Added", `Now monitoring ${symbol.toUpperCase()} (${condition})`, "success");
    } catch {
      setError("Could not create rule. Check your inputs.");
    }
  }

  async function handleDeleteRule(id: string) {
    try {
      const res = await fetch(`${API}/alerts/rules/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      setRules((prev) => prev.filter((r) => r.id !== id));
      showToast("Rule Removed", "Risk rule deleted from Supabase.", "info");
    } catch {
      setError("Could not delete rule.");
    }
  }

  async function handleUpdateStatus(id: string, status: "ACKNOWLEDGED" | "RESOLVED") {
    try {
      const res = await fetch(`${API}/incidents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Update failed");
      const updated: Incident = await res.json();
      setIncidents((prev) => prev.map((inc) => (inc.id === id ? updated : inc)));
      setSelectedIncident(updated);
      showToast("Incident Updated", `Marked as ${status}.`, "success");
    } catch {
      setError("Could not update incident status.");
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

  const chartData = [...incidents]
    .reverse()
    .slice(-10)
    .map((inc, idx) => ({
      name: `#${idx + 1}`,
      symbol: inc.symbol,
      latency: inc.detection_latency_ms ?? 0,
    }));

  const currentMarketStatus = overview?.markets[activeMarket];
  const visibleQuotes =
    overview?.quotes.filter((q) => q.market === activeMarket) ?? [];

  const tickerItems = overview?.quotes ?? [];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#050811] text-slate-100">
      {/* Subtle Neon Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute top-1/3 right-0 h-96 w-96 rounded-full bg-emerald-500/10 blur-[130px]" />
      </div>

      {/* Live Scrolling Ticker Tape */}
      {tickerItems.length > 0 && (
        <div className="relative z-10 border-b border-white/10 bg-black/40 backdrop-blur-md overflow-hidden py-2">
          <div className="animate-ticker gap-8 px-4">
            {[...tickerItems, ...tickerItems].map((q, idx) => (
              <div
                key={`${q.symbol}-${idx}`}
                className="flex items-center gap-2 text-xs whitespace-nowrap"
              >
                <span className="font-semibold text-slate-200">{q.symbol}</span>
                <span className="font-mono text-slate-300">
                  {q.price !== null
                    ? `${q.currency === "INR" ? "₹" : "$"}${q.price.toLocaleString()}`
                    : "—"}
                </span>
                <span
                  className={`flex items-center font-mono ${
                    q.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {q.change_pct >= 0 ? "+" : ""}
                  {q.change_pct}%
                </span>
                {!q.is_open && (
                  <span className="text-[10px] text-amber-400/90">(Closed)</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <main className="relative z-10 max-w-6xl mx-auto p-6 md:p-10 space-y-8">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-6"
        >
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-cyan-300 via-emerald-300 to-white bg-clip-text text-transparent">
                Market Risk Telemetry
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                LIVE
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Multi-market monitoring (Crypto 24/7 &amp; NSE/BSE) with Gemini AI incident analysis
            </p>
          </div>
          <button
            onClick={runMarketCheck}
            disabled={checking}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 hover:brightness-110 transition disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
            {checking ? "Scanning Markets..." : "Run Market Check Now"}
          </button>
        </motion.header>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 backdrop-blur-md px-4 py-3 text-sm text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={Activity} label="Active Rules" value={String(rules.length)} accent="cyan" delay={0.05} />
          <StatCard icon={ShieldAlert} label="Open Incidents" value={String(openIncidents)} accent="rose" delay={0.1} />
          <StatCard icon={Zap} label="Avg Latency" value={`${avgLatency} ms`} accent="amber" delay={0.15} />
          <StatCard icon={Cpu} label="AI Coverage" value={`${aiPct}%`} accent="emerald" delay={0.2} />
        </section>

        {/* Multi-Market Switcher + Latency Chart */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
              <div className="inline-flex rounded-xl bg-black/40 p-1 border border-white/10">
                {(["CRYPTO", "INDIA"] as const).map((mkt) => (
                  <button
                    key={mkt}
                    onClick={() => setActiveMarket(mkt)}
                    className={`relative px-4 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                      activeMarket === mkt ? "text-slate-950" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {activeMarket === mkt && (
                      <motion.div
                        layoutId="marketTab"
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    )}
                    <span className="relative z-10">
                      {mkt === "CRYPTO" ? "Crypto (24/7)" : "Indian Market (NSE)"}
                    </span>
                  </button>
                ))}
              </div>

              {currentMarketStatus && (
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium border ${
                      currentMarketStatus.is_open
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {currentMarketStatus.status_label}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleQuotes.length === 0 ? (
                <p className="text-sm text-slate-500 col-span-2 py-6 text-center">
                  Loading live quotes...
                </p>
              ) : (
                visibleQuotes.map((q) => (
                  <motion.div
                    key={q.symbol}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-xl border border-white/10 bg-black/30 p-4 hover:border-cyan-500/40 transition"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-white">{q.name}</p>
                        <p className="text-[11px] font-mono text-slate-400">{q.symbol}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-mono ${
                          q.change_pct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {q.change_pct >= 0 ? (
                          <TrendingUp className="h-3.5 w-3.5" />
                        ) : (
                          <TrendingDown className="h-3.5 w-3.5" />
                        )}
                        {q.change_pct >= 0 ? "+" : ""}
                        {q.change_pct}%
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline justify-between">
                      <p className="text-xl font-bold font-mono text-slate-100">
                        {q.price !== null
                          ? `${q.currency === "INR" ? "₹" : "$"}${q.price.toLocaleString()}`
                          : "—"}
                      </p>
                      <p className="text-[11px] text-slate-500">{q.as_of}</p>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>

          {/* Detection Latency Chart */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-5 flex flex-col">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Detection Latency (ms)
            </h2>
            <p className="text-xs text-slate-500 mb-4">Recent incident response telemetry</p>
            <div className="flex-1 min-h-[180px]">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500">
                  No latency data yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="latGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke="#475569" fontSize={11} />
                    <YAxis stroke="#475569" fontSize={11} width={35} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        borderColor: "rgba(255,255,255,0.1)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="latency"
                      stroke="#22d3ee"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#latGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </section>

        {/* Create Rule + Active Rules */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-5 space-y-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Risk Rule Engine
          </h2>
          <form onSubmit={handleAddRule} className="flex flex-col sm:flex-row gap-3">
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              placeholder="BTCUSDT"
              className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-sm focus:border-cyan-400 outline-none"
            />
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-sm focus:border-cyan-400 outline-none"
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
              className="rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-sm focus:border-cyan-400 outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-100 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Rule
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {rules.map((r) => (
              <div
                key={r.id}
                className="inline-flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-cyan-300">{r.symbol}</span>
                <span className="text-slate-400">{r.condition_type}</span>
                <span className="font-mono text-white">${r.threshold_value.toLocaleString()}</span>
                <button
                  onClick={() => handleDeleteRule(r.id)}
                  title="Delete rule"
                  className="text-slate-500 hover:text-rose-400 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Incidents Table */}
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recent Incidents
            </h2>
            <span className="text-[11px] text-slate-500">
              Click any row to open detailed AI report
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-black/30 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Symbol</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Latency</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                  <th className="px-5 py-3 font-medium">AI Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {incidents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                      No incidents logged yet. Click &ldquo;Run Market Check Now&rdquo;.
                    </td>
                  </tr>
                ) : (
                  incidents.map((inc) => (
                    <tr
                      key={inc.id}
                      onClick={() => setSelectedIncident(inc)}
                      className="hover:bg-white/[0.04] transition cursor-pointer"
                    >
                      <td className="px-5 py-4 font-semibold text-white">{inc.symbol}</td>
                      <td className="px-5 py-4 font-mono text-slate-200">
                        ${inc.trigger_price.toLocaleString()}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={inc.status} />
                      </td>
                      <td className="px-5 py-4 font-mono text-slate-300">
                        {inc.detection_latency_ms ?? "—"} ms
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                            inc.analysis_source === "AI"
                              ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                              : "bg-amber-500/10 text-amber-300 border-amber-500/30"
                          }`}
                        >
                          {inc.analysis_source}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-300 max-w-sm truncate">
                        {inc.ai_summary || "No summary recorded."}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Blurred Pop-Up Modal for Incident Inspection */}
      <AnimatePresence>
        {selectedIncident && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedIncident(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-[#0b1120]/95 p-6 shadow-2xl shadow-cyan-950/60 space-y-5"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold text-white">{selectedIncident.symbol}</h3>
                    <StatusBadge status={selectedIncident.status} />
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {new Date(selectedIncident.created_at).toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedIncident(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <p className="text-[10px] uppercase text-slate-400">Trigger Price</p>
                  <p className="font-mono font-semibold text-white mt-0.5">
                    ${selectedIncident.trigger_price.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <p className="text-[10px] uppercase text-slate-400">Latency</p>
                  <p className="font-mono font-semibold text-cyan-300 mt-0.5">
                    {selectedIncident.detection_latency_ms ?? "—"} ms
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3">
                  <p className="text-[10px] uppercase text-slate-400">Source</p>
                  <p className="font-semibold text-emerald-300 mt-0.5">
                    {selectedIncident.analysis_source}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 mb-1.5">
                  AI Incident Analysis
                </p>
                <p className="text-sm leading-relaxed text-slate-200">
                  {selectedIncident.ai_summary || "No summary recorded."}
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => handleUpdateStatus(selectedIncident.id, "ACKNOWLEDGED")}
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                >
                  Acknowledge
                </button>
                <button
                  onClick={() => handleUpdateStatus(selectedIncident.id, "RESOLVED")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Resolved
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Corner Toast Pop-Up */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, x: 80 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 80 }}
            className="fixed bottom-6 right-6 z-50 w-80 rounded-xl border border-white/15 bg-slate-900/95 backdrop-blur-xl p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p
                  className={`text-sm font-semibold ${
                    toast.type === "alert"
                      ? "text-rose-400"
                      : toast.type === "success"
                      ? "text-emerald-400"
                      : "text-cyan-400"
                  }`}
                >
                  {toast.title}
                </p>
                <p className="text-xs text-slate-300 mt-1">{toast.body}</p>
              </div>
              <button
                onClick={() => setToast(null)}
                className="text-slate-500 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  delay,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  accent: "cyan" | "rose" | "amber" | "emerald";
  delay: number;
}) {
  const ring = {
    cyan: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
    rose: "text-rose-400 bg-rose-500/10 border-rose-500/20",
    amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  }[accent];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-4 hover:border-white/20 transition"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-slate-400">{label}</p>
        <div className={`rounded-lg border p-1.5 ${ring}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <p className="mt-2 text-2xl font-bold font-mono text-white">{value}</p>
    </motion.div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "RESOLVED"
      ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
      : status === "ACKNOWLEDGED"
      ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
      : "bg-rose-500/10 text-rose-300 border-rose-500/30";
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${styles}`}>
      {status}
    </span>
  );
}
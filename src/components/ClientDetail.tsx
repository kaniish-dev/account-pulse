"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, AlertTriangle, Sparkles, FileText, Search, ExternalLink, Layers } from "lucide-react";
import type { Client, DraftKind, OutOfScopeRequest } from "@/lib/types";
import {
  forecastClient,
  computeHealth,
  computeWorkload,
  computeGaps,
  clientOpportunities,
  recommendAction,
} from "@/lib/engine";
import { buildDraft } from "@/lib/drafts";
import { formatMoney } from "@/lib/money";
import { computeClicksTrendPct, computeTargetDeltaPct, computeWorkloadHeadroomPct } from "@/lib/trends";
import type { SerpSearchResult } from "@/lib/serpapi";
import { HealthChip, HealthMetricTrend, Bar, Sparkline, Tag } from "./ui";
import { useSlidingIndicator } from "./Tactile";

const DRAFT_TABS: { key: DraftKind; label: string }[] = [
  { key: "rescue", label: "Rescue plan" },
  { key: "wins", label: "Wins summary" },
  { key: "pitch", label: "Add-on pitch" },
  { key: "scope", label: "Scope note" },
];

export function ClientDetail({ client }: { client: Client }) {
  const manager = client.manager;
  const [requests, setRequests] = useState<OutOfScopeRequest[]>(client.requests);
  const [tab, setTab] = useState<DraftKind>(() => {
    const fc = forecastClient(client);
    const h = computeHealth(client, fc);
    const wl = computeWorkload(client);
    const o = clientOpportunities(client, h.band).find((x) => !x.blocked) ?? null;
    return recommendAction(h.band, wl, o).draftKind;
  });
  const [draftText, setDraftText] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);

  // Live SERP check state (SerpApi)
  const [serpQuery, setSerpQuery] = useState(() => `${client.name} ${client.industry.replace(/\s*\(.*?\)\s*/g, "")}`.trim());
  const [serpDomain, setSerpDomain] = useState(() => {
    const gsc = client.dataSources?.gsc ?? "";
    return gsc.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  });
  const [serpLoading, setSerpLoading] = useState(false);
  const [serpError, setSerpError] = useState("");
  const [serpResult, setSerpResult] = useState<SerpSearchResult | null>(null);

  const { containerRef: tabsRef, setItemRef: setTabRef, rect: tabRect } = useSlidingIndicator<HTMLDivElement>(tab);

  const derived: Client = useMemo(
    () => ({ ...client, manager, requests }),
    [client, manager, requests]
  );

  const forecast = useMemo(() => forecastClient(derived), [derived]);
  const health = useMemo(() => computeHealth(derived, forecast), [derived, forecast]);
  const workload = useMemo(() => computeWorkload(derived), [derived]);
  const gaps = useMemo(() => computeGaps(derived), [derived]);
  const ops = useMemo(() => clientOpportunities(derived, health.band), [derived, health.band]);
  const topOpp = useMemo(() => ops.find((o) => !o.blocked) ?? null, [ops]);
  const rec = useMemo(() => recommendAction(health.band, workload, topOpp), [health.band, workload, topOpp]);

  const view = { client: derived, health, workload, gaps, recommendation: rec, topOpportunity: topOpp };
  const activeTab: DraftKind = tab;
  const draft = useMemo(
    () => buildDraft(view, activeTab, forecast, topOpp),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, activeTab, forecast, topOpp, health.band]
  );
  const shownDraft = draftText ?? draft.body;

  function toggleScope(id: string) {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, inScope: !r.inScope } : r)));
    setDraftText(null);
  }
  function setHours(id: string, h: number) {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, estimatedHours: h } : r)));
  }

  async function record(result: string) {
    await fetch("/api/outcomes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: client.id,
        clientName: client.name,
        action: rec.label,
        result,
        note: `${rec.kind} · health ${health.score}`,
      }),
    }).catch(() => {});
    setRecorded(true);
    setTimeout(() => setRecorded(false), 2500);
  }

  async function runSerpCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!serpQuery.trim()) return;
    setSerpLoading(true);
    setSerpError("");
    try {
      const res = await fetch("/api/serp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: serpQuery, domain: serpDomain || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "SERP check failed.");
      setSerpResult(data.result as SerpSearchResult);
    } catch (err) {
      setSerpError(err instanceof Error ? err.message : "Could not run SERP check.");
    } finally {
      setSerpLoading(false);
    }
  }

  const money = (n: number) => formatMoney(n, client.currency);
  const clicksTrendPct = useMemo(() => computeClicksTrendPct(derived.history), [derived.history]);
  const targetGapPct = useMemo(
    () => computeTargetDeltaPct(derived.history, derived.monthlyTarget),
    [derived.history, derived.monthlyTarget]
  );
  const headroomPct = computeWorkloadHeadroomPct(workload.usedPct);

  return (
    <div className="animate-fade-in">
      <Link
        href="/"
        className="mb-5 inline-flex items-center gap-1.5 rounded-lg border border-paper-border bg-white px-3 py-1.5 font-mono text-xs font-medium text-ink-muted transition-all duration-200 ease-spring hover:-translate-x-0.5 hover:border-ink hover:text-ink hover:shadow-tactile-xs"
      >
        <ArrowLeft size={14} /> Portfolio
      </Link>

      {/* Header */}
      <div className="mb-7 flex flex-col gap-4 border-b border-paper-line pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className={clsx("accent mt-1 h-12 shrink-0", `accent-${health.band}`)} />
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-[-0.035em] sm:text-3xl">{client.name}</h1>
            <p className="mt-1 font-mono text-xs text-ink-faint">
              {client.industry} · {client.accountManager} · <span className="font-semibold text-ink">{money(client.retainer)}/mo</span>
            </p>
            {client.dataSources && (client.dataSources.ga4 || client.dataSources.gsc || client.dataSources.sheet) && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {client.dataSources.ga4 && <Tag>GA4 connected</Tag>}
                {client.dataSources.gsc && <Tag>GSC connected</Tag>}
                {client.dataSources.sheet && <Tag>Sheet · {client.dataSources.sheet}</Tag>}
              </div>
            )}
          </div>
        </div>
        <div className="flex w-full items-center justify-between gap-4 border-t border-paper-line/70 pt-3 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Sparkline points={client.history.slice(-12).map((p) => p.clicks)} width={110} height={34} />
            <div className="flex flex-wrap items-center gap-2">
              <HealthMetricTrend value={clicksTrendPct} badge label="MoM" />
              <HealthMetricTrend value={targetGapPct} label="vs target" />
            </div>
          </div>
          <div className="shrink-0 text-right">
            <HealthChip band={health.band} />
            <div className="tnum mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">{health.score}</div>
          </div>
        </div>
      </div>

      {/* Recommendation banner */}
      <div className="mb-7 rounded-2xl border-[1.5px] border-ink bg-ink p-6 text-white shadow-tactile">
        <div className="flex items-start gap-3.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-ink">
            <Sparkles size={16} />
          </span>
          <div>
            <div className="kicker text-white/60">Recommended action</div>
            <div className="mt-1 font-display text-xl font-bold tracking-[-0.02em]">{rec.label}</div>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-white/75">{rec.rationale}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: health + AM inputs */}
        <div className="space-y-6 lg:col-span-3">
          <div className="card card-pad">
            <h3 className="text-base font-bold tracking-[-0.02em]">Health breakdown</h3>
            <p className="mt-0.5 text-xs text-ink-faint">{health.reason}</p>
            <div className="mt-4 space-y-4">
              {health.params.map((p) => {
                const detailReason =
                  p.key === "performance"
                    ? `Latest organic clicks (${(client.history[client.history.length - 1]?.clicks ?? 0).toLocaleString()}) vs monthly target (${client.monthlyTarget.toLocaleString()}).`
                    : p.key === "delivery"
                      ? `${client.services.filter((s) => s.contracted > 0 && s.delivered >= s.contracted).length}/${client.services.filter((s) => s.contracted > 0).length} contracted services fully delivered.`
                      : p.key === "commercial"
                        ? `${Math.round(workload.usedPct * 100)}% hours utilization (${workload.usedHours}/${workload.plannedHours}h) · ${workload.outOfScopeHours}h out-of-scope.`
                        : p.note || "Tracked from account coordination and SLA signals.";
                return (
                  <div key={p.key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold">{p.label}</span>
                      {p.score === null ? (
                        <div className="flex items-center gap-2">
                          <HealthMetricTrend value={null} />
                          <Tag>Not entered</Tag>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          {p.key === "performance" && (
                            <HealthMetricTrend value={targetGapPct} badge label="vs target" />
                          )}
                          <span className="tnum font-semibold text-ink">{p.score}/100</span>
                        </div>
                      )}
                    </div>
                    <Bar value={p.score ?? 0} />
                    <p className="mt-1 text-[11px] text-ink-faint">{detailReason}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="text-base font-bold tracking-[-0.02em]">Health reasoning &amp; signals</h3>
            <p className="mt-0.5 text-xs text-ink-faint">Fixed assessment derived from KPI results, delivery completion, and workload.</p>
            <ul className="mt-4 space-y-2.5 text-xs text-ink-soft">
              <li className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5">
                <strong className="text-ink">Primary driver:</strong> {health.reason}
              </li>
              <li className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5">
                <strong className="text-ink">Recommended action:</strong> {rec.label} — {rec.rationale}
              </li>
              <li className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5">
                <strong className="text-ink">Workload &amp; scope:</strong> {workload.usedHours}/{workload.plannedHours} planned hrs used ({Math.round(workload.usedPct * 100)}%)
                {workload.outOfScopeHours > 0 ? ` with ${workload.outOfScopeHours} out-of-scope hrs flagged.` : " — within monthly scope."}
              </li>
            </ul>
          </div>
        </div>

        {/* Right: workload + gaps */}
        <div className="space-y-6 lg:col-span-2">
          <div className="card card-pad">
            <h3 className="text-base font-bold tracking-[-0.02em]">Workload this month</h3>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <div className="tnum text-3xl font-bold tracking-tight">{Math.round(workload.usedPct * 100)}%</div>
                <div className="font-mono text-xs text-ink-faint">
                  {workload.usedHours} / {workload.plannedHours} planned hrs
                </div>
              </div>
              {workload.overPlan ? (
                <span className="chip-red"><AlertTriangle size={12} /> Over plan</span>
              ) : workload.earlyAlert ? (
                <span className="chip-amber">80%+ used</span>
              ) : (
                <span className="chip-green">On plan</span>
              )}
            </div>
            <div className="mt-3"><Bar value={workload.usedHours} max={workload.plannedHours} over={workload.overPlan} /></div>
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-ink-faint">Plan headroom</span>
              <HealthMetricTrend value={headroomPct} decimals={0} badge />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-ink-faint">Unpaid out-of-scope</span>
              <span className="tnum font-semibold">{workload.outOfScopeHours} hrs</span>
            </div>
            {workload.repeatedOutOfScope.length > 0 && (
              <div className="mt-3 rounded-xl border border-paper-border bg-paper-soft px-3 py-2.5 text-xs">
                Repeated request: <span className="font-semibold">{workload.repeatedOutOfScope[0].count}× {workload.repeatedOutOfScope[0].service}</span> — strongest upsell signal.
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="text-base font-bold tracking-[-0.02em]">Extra requests</h3>
            <p className="mt-0.5 text-xs text-ink-faint">Toggle scope or correct the hours — the workload updates.</p>
            <ul className="mt-3 space-y-2.5">
              {requests.length === 0 && <li className="text-xs text-ink-faint">No extra requests logged.</li>}
              {requests.map((r) => (
                <li key={r.id} className="rounded-xl border border-paper-border bg-paper-soft/60 p-3">
                  <div className="text-xs font-medium text-ink">{r.text}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <button
                      onClick={() => toggleScope(r.id)}
                      className={clsx(
                        "rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-all duration-200 ease-spring",
                        r.inScope
                          ? "border border-paper-border bg-white text-ink-muted hover:border-ink"
                          : "bg-ink text-white shadow-tactile-xs"
                      )}
                    >
                      {r.inScope ? "In scope" : "Out of scope"}
                    </button>
                    <div className="flex items-center gap-1 font-mono text-[11px] text-ink-faint">
                      <input
                        type="number"
                        min={0}
                        value={r.estimatedHours}
                        onChange={(e) => setHours(r.id, Number(e.target.value))}
                        className="inp tnum w-14 px-2 py-1 text-right text-xs"
                      />
                      hrs
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Service usage & gaps */}
      <div className="mt-6 card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-[-0.02em]">Service usage and gaps</h3>
            <p className="mt-0.5 max-w-3xl text-xs text-ink-faint">
              A delivery gap means contracted work is behind — it lowers health and is never pitched. An adoption gap is a
              service the evidence says they need but don&apos;t buy — that&apos;s the expansion opportunity.
            </p>
          </div>
          <Link href={`/scope?client=${client.id}`} className="group btn-ghost shrink-0 px-3 py-1.5 text-xs">
            <Layers size={14} />
            <span>Open Scope Master</span>
            <ArrowRight size={13} className="arrow-bounce" />
          </Link>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-2.5 pr-4 font-semibold">Service</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Contracted</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Delivered</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Expected</th>
                <th className="py-2.5 font-semibold">Gap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {gaps.map((g) => {
                const svc = derived.services.find((s) => s.key === g.key)!;
                return (
                  <tr key={g.key}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold">{g.label}</div>
                      {svc.evidenceNote && g.kind === "adoption" && (
                        <div className="mt-0.5 max-w-sm text-[11px] text-ink-faint">{svc.evidenceNote}</div>
                      )}
                    </td>
                    <td className="py-3 pr-4 tnum text-ink-muted">{g.contracted || "—"}</td>
                    <td className="py-3 pr-4 tnum text-ink-muted">{g.contracted ? g.delivered : "—"}</td>
                    <td className="py-3 pr-4 tnum text-ink-muted">{g.expected}</td>
                    <td className="py-3">
                      {g.kind === "delivery" ? (
                        <span className="chip-red">Behind · {g.gap}</span>
                      ) : g.kind === "adoption" ? (
                        <span className="chip-amber">Opportunity · {g.gap}</span>
                      ) : (
                        <span className="font-mono text-xs text-ink-faint">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live SERP check (SerpApi) */}
      <div className="mt-6 card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Search size={16} className="text-ink" />
            <h3 className="text-base font-bold tracking-[-0.02em]">Live SERP &amp; AI Overview check</h3>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            Powered by SerpApi
          </span>
        </div>
        <p className="mt-0.5 text-xs text-ink-faint">
          Check live Google organic rankings, AI Overview presence, and SERP features for a target keyword.
        </p>

        <form onSubmit={runSerpCheck} className="mt-4 grid gap-3 sm:grid-cols-[1.5fr_1fr_auto]">
          <input
            value={serpQuery}
            onChange={(e) => setSerpQuery(e.target.value)}
            placeholder="Keyword to check, e.g. specialty coffee india"
            className="inp"
          />
          <input
            value={serpDomain}
            onChange={(e) => setSerpDomain(e.target.value)}
            placeholder="Client domain (optional), e.g. abcoffee.in"
            className="inp font-mono text-xs"
          />
          <button type="submit" disabled={serpLoading} className="btn-primary whitespace-nowrap disabled:opacity-50">
            {serpLoading ? "Checking…" : "Run SERP check"}
          </button>
        </form>

        {serpError && (
          <div className="mt-3 rounded-xl border border-ink bg-paper-soft px-3.5 py-2.5 text-xs font-medium text-ink">
            {serpError}
          </div>
        )}

        {serpResult && (
          <div className="animate-fade-in mt-4 space-y-3 rounded-xl border border-paper-border bg-paper-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {serpResult.domain && (
                  <span
                    className={clsx(
                      "tnum rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      serpResult.domainPosition !== null
                        ? "border border-[#16A34A]/20 bg-[#DCFCE7] text-[#16A34A]"
                        : "border border-[#DC2626]/20 bg-[#FEE2E2] text-[#DC2626]"
                    )}
                  >
                    {serpResult.domainPosition !== null
                      ? `${serpResult.domain} ranks #${serpResult.domainPosition}`
                      : `${serpResult.domain} not in top 10`}
                  </span>
                )}
                <Tag>{serpResult.features.aiOverview ? "AI Overview present" : "No AI Overview"}</Tag>
                {serpResult.features.localPack && <Tag>Local Pack</Tag>}
                {serpResult.features.featuredSnippet && <Tag>Featured Snippet</Tag>}
              </div>
              {serpResult.totalResults !== null && (
                <span className="font-mono text-[11px] text-ink-faint tnum">
                  ~{serpResult.totalResults.toLocaleString()} results
                </span>
              )}
            </div>

            <ul className="divide-y divide-paper-line rounded-xl border border-paper-border bg-white">
              {serpResult.organicResults.slice(0, 5).map((item) => {
                const isClientMatch =
                  serpResult.domain &&
                  (item.domain === serpResult.domain || item.domain.endsWith(`.${serpResult.domain}`));
                return (
                  <li
                    key={`${item.position}-${item.link}`}
                    className={clsx(
                      "flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs",
                      isClientMatch && "bg-paper-soft"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-paper-border bg-paper-soft font-mono text-[11px] font-bold text-ink tnum">
                        #{item.position}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-ink">{item.title}</div>
                        <div className="truncate font-mono text-[11px] text-ink-faint">{item.domain}</div>
                      </div>
                    </div>
                    {item.link && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 rounded-md p-1 text-ink-faint transition-colors hover:bg-paper-muted hover:text-ink"
                        aria-label={`Open ${item.title}`}
                      >
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </li>
                );
              })}
              {serpResult.organicResults.length === 0 && (
                <li className="px-3.5 py-4 text-center text-xs text-ink-faint">No organic results returned.</li>
              )}
            </ul>
          </div>
        )}
      </div>

      {/* Draft panel */}
      <div className="mt-6 card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-5 py-4 sm:px-6">
          <FileText size={16} className="text-ink" />
          <h3 className="text-base font-bold tracking-[-0.02em]">Draft</h3>
          <span className="ml-1 text-xs text-ink-faint">AI writes this from the facts above — rules check it before it goes out.</span>
        </div>
        <div className="hairline" />
        <div className="px-5 pt-4 sm:px-6">
          <div ref={tabsRef} className="relative inline-flex flex-wrap gap-1 rounded-xl border border-paper-border bg-paper-soft p-1">
            {tabRect.ready && (
              <div
                aria-hidden
                className="pointer-events-none absolute left-0 top-0 z-0 rounded-lg bg-ink shadow-tactile-xs"
                style={{
                  width: `${tabRect.width}px`,
                  height: `${tabRect.height}px`,
                  transform: `translate3d(${tabRect.left}px, ${tabRect.top}px, 0)`,
                  transition:
                    "transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1), width 280ms cubic-bezier(0.34, 1.56, 0.64, 1), height 280ms cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}
              />
            )}
            {DRAFT_TABS.map((t) => (
              <button
                key={t.key}
                ref={setTabRef(t.key)}
                onClick={() => { setTab(t.key); setDraftText(null); }}
                className={clsx(
                  "relative z-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  tab === t.key ? "text-white" : "text-ink-muted hover:text-ink"
                )}
              >
                {t.label}{rec.draftKind === t.key ? " •" : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="px-5 py-4 sm:px-6">
          <div className="mb-2 font-mono text-xs font-semibold text-ink-faint">{draft.title}</div>
          <textarea
            value={shownDraft}
            onChange={(e) => setDraftText(e.target.value)}
            rows={14}
            className="inp resize-y bg-paper-soft p-4 font-mono text-[13px] leading-relaxed"
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-ink-faint">Record what happened:</span>
            {["accepted", "declined", "saved", "pending"].map((r) => (
              <button key={r} onClick={() => record(r)} className="btn-ghost px-3 py-1.5 text-xs capitalize">
                {r}
              </button>
            ))}
            {recorded && (
              <span className="animate-pop-in inline-flex items-center gap-1 rounded-full border border-ink bg-ink px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                <Check size={12} /> Recorded
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

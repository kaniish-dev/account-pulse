"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import clsx from "clsx";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  AlertTriangle,
  Sparkles,
  FileText,
  Search,
  ExternalLink,
  Layers,
  Globe,
  Pencil,
} from "lucide-react";
import type { AccountManager, Client, DraftKind, OutOfScopeRequest, ServiceKey } from "@/lib/types";
import {
  forecastClient,
  computeHealth,
  computeWorkload,
  computeGaps,
  clientOpportunities,
  recommendAction,
  type OpportunityContext,
} from "@/lib/engine";
import { serviceLabel } from "@/lib/services";
import type { ScopeSummary } from "@/lib/scopeMaster";
import { buildDraft } from "@/lib/drafts";
import { getClientDomain } from "@/lib/domains";
import { formatMoney } from "@/lib/money";
import { computeClicksTrendPct, computeTargetDeltaPct, computeWorkloadHeadroomPct } from "@/lib/trends";
import type { SerpSearchResult } from "@/lib/serpapi";
import { ClientDrivePanel } from "./ClientDrivePanel";
import { EditProjectModal } from "./EditProjectModal";
import { HealthChip, HealthMetricTrend, Bar, Sparkline, Tag } from "./ui";
import { useSlidingIndicator } from "./Tactile";

const DRAFT_TABS: { key: DraftKind; label: string }[] = [
  { key: "rescue", label: "Rescue plan" },
  { key: "wins", label: "Wins summary" },
  { key: "pitch", label: "Add-on pitch" },
  { key: "scope", label: "Scope note" },
];

export interface ClientScopeDeliverySummary {
  deliveryHealthPct: number | null;
  totalItems: number;
  completedTotal: number;
  plannedTotal: number | null;
  underDeliveredCount: number;
  onTargetCount: number;
  overDeliveredCount: number;
  byService?: { service: string; completed: number; planned: number | null; pct: number | null }[];
  laggingTasks?: string[];
}

export function ClientDetail({
  client,
  managers = [],
  canViewRetainer = true,
  activeRole = "Founder",
  scopeDeliverySummary,
  scopeSummary,
  oppContext,
}: {
  client: Client;
  managers?: AccountManager[];
  canViewRetainer?: boolean;
  activeRole?: string;
  scopeDeliverySummary?: ClientScopeDeliverySummary;
  scopeSummary?: ScopeSummary;
  oppContext?: OpportunityContext;
}) {
  const router = useRouter();
  const [clientState, setClientState] = useState<Client>(client);
  const [editOpen, setEditOpen] = useState(false);
  const manager = clientState.manager;
  const [requests, setRequests] = useState<OutOfScopeRequest[]>(client.requests);
  const [tab, setTab] = useState<DraftKind>(() => {
    const fc = forecastClient(client);
    const h = computeHealth(client, fc, scopeDeliverySummary?.deliveryHealthPct);
    const wl = computeWorkload(client, scopeSummary);
    const o = clientOpportunities(client, h.band, oppContext).find((x) => !x.blocked) ?? null;
    return recommendAction(h.band, wl, o).draftKind;
  });
  const [draftText, setDraftText] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);

  // AI Executive Diagnosis & Draft polish state
  const [aiDiagLoading, setAiDiagLoading] = useState(false);
  const [aiDiag, setAiDiag] = useState<{
    text: string;
    mode: string;
    costUsd: number;
    cacheHit: boolean;
  } | null>(null);
  const [aiDraftLoading, setAiDraftLoading] = useState(false);
  const [aiDraftMeta, setAiDraftMeta] = useState<{ mode: string; costUsd: number; cacheHit: boolean } | null>(null);

  // Live SERP check state (SerpApi)
  const [serpQuery, setSerpQuery] = useState(() => `${client.name} ${client.industry.replace(/\s*\(.*?\)\s*/g, "")}`.trim());
  const [serpDomain, setSerpDomain] = useState(() => getClientDomain(client));
  const [serpLoading, setSerpLoading] = useState(false);
  const [serpError, setSerpError] = useState("");
  const [serpResult, setSerpResult] = useState<SerpSearchResult | null>(null);

  const { containerRef: tabsRef, setItemRef: setTabRef, rect: tabRect } = useSlidingIndicator<HTMLDivElement>(tab);

  const derived: Client = useMemo(
    () => ({ ...clientState, manager, requests }),
    [clientState, manager, requests]
  );

  const forecast = useMemo(() => forecastClient(derived), [derived]);
  const health = useMemo(
    () => computeHealth(derived, forecast, scopeDeliverySummary?.deliveryHealthPct),
    [derived, forecast, scopeDeliverySummary?.deliveryHealthPct]
  );
  const workload = useMemo(() => computeWorkload(derived, scopeSummary), [derived, scopeSummary]);
  const gaps = useMemo(() => computeGaps(derived), [derived]);
  const ops = useMemo(() => clientOpportunities(derived, health.band, oppContext), [derived, health.band, oppContext]);
  const topOpp = useMemo(() => ops.find((o) => !o.blocked) ?? null, [ops]);
  const rec = useMemo(() => recommendAction(health.band, workload, topOpp), [health.band, workload, topOpp]);

  const view = { client: derived, health, workload, gaps, recommendation: rec, topOpportunity: topOpp };
  const activeTab: DraftKind = tab;
  const draft = useMemo(
    () => buildDraft(view, activeTab, forecast, topOpp, canViewRetainer),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, activeTab, forecast, topOpp, health.band, canViewRetainer]
  );
  const shownDraft = draftText ?? draft.body;

  function toggleScope(id: string) {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, inScope: !r.inScope } : r)));
    setDraftText(null);
  }

  async function record(result: string) {
    await fetch("/api/outcomes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: clientState.id,
        clientName: clientState.name,
        action: rec.label,
        result,
        note: `${rec.kind} · health ${health.score}`,
      }),
    }).catch(() => {});
    setRecorded(true);
    setTimeout(() => setRecorded(false), 2500);
  }

  async function runAiDiagnosis() {
    setAiDiagLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "client_diagnosis", clientId: clientState.id }),
      });
      const j = await res.json();
      if (res.ok && j.text) {
        setAiDiag({
          text: j.text,
          mode: j.mode || "Pulse Brain",
          costUsd: Number(j.costUsd || 0),
          cacheHit: Boolean(j.cacheHit),
        });
      }
    } finally {
      setAiDiagLoading(false);
    }
  }

  async function runAiDraft() {
    setAiDraftLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "comms_draft", clientId: clientState.id, draftKind: activeTab }),
      });
      const j = await res.json();
      if (res.ok && j.text) {
        setDraftText(j.text);
        setAiDraftMeta({
          mode: j.mode || "Pulse Brain",
          costUsd: Number(j.costUsd || 0),
          cacheHit: Boolean(j.cacheHit),
        });
      }
    } finally {
      setAiDraftLoading(false);
    }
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

  const money = (n: number) => formatMoney(n, clientState.currency);
  const resolvedDomain = getClientDomain(clientState);
  const competitors = clientState.competitors ?? [];
  const clicksTrendPct = useMemo(() => computeClicksTrendPct(derived.history), [derived.history]);
  const targetGapPct = useMemo(
    () => computeTargetDeltaPct(derived.history, derived.monthlyTarget),
    [derived.history, derived.monthlyTarget]
  );
  const scopeDeliveredUnits = scopeDeliverySummary?.completedTotal ?? workload.deliveredUnits;
  const scopePlannedUnits = scopeDeliverySummary?.plannedTotal ?? workload.plannedUnits;
  const scopePct =
    scopePlannedUnits && scopePlannedUnits > 0
      ? Math.round((scopeDeliveredUnits / scopePlannedUnits) * 100)
      : Math.round(workload.usedPct * 100);
  const scopeVariance = scopeDeliveredUnits - (scopePlannedUnits ?? 0);
  const isOverDelivered = scopeVariance > 0 || workload.overPlan;
  const isUnderDelivered = scopePlannedUnits !== null && scopePlannedUnits > 0 && scopePct < 85;
  const headroomPct = computeWorkloadHeadroomPct(scopePct / 100);

  return (
    <div className="animate-fade-in">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-paper-border bg-white px-3 py-1.5 font-mono text-xs font-medium text-ink-muted transition-all duration-200 ease-spring hover:-translate-x-0.5 hover:border-ink hover:text-ink hover:shadow-tactile-xs"
        >
          <ArrowLeft size={14} /> Portfolio
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="btn-ghost px-3.5 py-1.5 text-xs"
          >
            <Pencil size={13} /> Edit project details
          </button>
          <Link
            href={`/onboarding?edit=${clientState.id}`}
            className="btn-ghost px-3.5 py-1.5 text-xs"
          >
            <Layers size={13} /> Full wizard
          </Link>
        </div>
      </div>

      {/* Header */}
      <div className="mb-7 flex flex-col gap-4 border-b border-paper-line pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className={clsx("accent mt-1 h-12 shrink-0", `accent-${health.band}`)} />
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-[-0.035em] sm:text-3xl">{clientState.name}</h1>
            <p className="mt-1 font-mono text-xs text-ink-faint">
              {clientState.industry} · {clientState.accountManager} ·{" "}
              {canViewRetainer ? (
                <span className="font-semibold text-ink">{money(clientState.retainer)}/mo</span>
              ) : (
                <span className="rounded bg-paper-soft px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
                  Retainer restricted ({activeRole})
                </span>
              )}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {resolvedDomain && (
                <a
                  href={`https://${resolvedDomain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink/25 bg-paper-soft px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-ink"
                >
                  <Globe size={11} />
                  {resolvedDomain}
                  <ExternalLink size={10} className="text-ink-faint" />
                </a>
              )}
              {clientState.dataSources?.ga4 && <Tag>GA4 connected</Tag>}
              {clientState.dataSources?.gsc && <Tag>GSC connected</Tag>}
              {clientState.dataSources?.sheet && <Tag>Sheet · {clientState.dataSources.sheet}</Tag>}
            </div>
          </div>
        </div>
        <div className="flex w-full items-center justify-between gap-4 border-t border-paper-line/70 pt-3 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <Sparkline points={clientState.history.slice(-12).map((p) => p.clicks)} width={110} height={34} />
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

      {/* Domain & Competitors Overview */}
      <div className="mb-7 rounded-2xl border border-paper-border bg-white px-5 py-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Globe size={15} className="text-ink" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Competitor domains ({competitors.length})
            </span>
            {resolvedDomain && (
              <span className="font-mono text-[11px] text-ink-faint">
                against <strong className="text-ink">{resolvedDomain}</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="font-mono text-[11px] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
          >
            {competitors.length > 0 ? "Manage competitors" : "+ Add competitors"}
          </button>
        </div>
        {competitors.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {competitors.map((comp) => (
              <span
                key={comp}
                className="inline-flex items-center gap-1.5 rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 font-mono text-xs font-medium text-ink"
              >
                {comp}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-ink-faint">
            No competitor domains added yet. Click &ldquo;+ Add competitors&rdquo; or &ldquo;Edit project details&rdquo; to track as many competitors as needed.
          </p>
        )}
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold tracking-[-0.02em]">Health breakdown</h3>
                <p className="mt-0.5 text-xs text-ink-faint">{health.reason}</p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                Click any pillar for full KPIs →
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {health.params.map((p) => {
                const detailReason =
                  p.key === "performance"
                    ? `Outcomes · Latest clicks (${(clientState.history[clientState.history.length - 1]?.clicks ?? 0).toLocaleString()}) vs target (${clientState.monthlyTarget.toLocaleString()}). Includes SEO, Radar 37 AI Visibility & SLA alerts.`
                    : p.key === "delivery"
                      ? scopeDeliverySummary && scopeDeliverySummary.deliveryHealthPct !== null
                        ? `Monthly Scope: ${scopeDeliverySummary.completedTotal}/${scopeDeliverySummary.plannedTotal ?? "N/A"} units across ${scopeDeliverySummary.totalItems} deliverables (${scopeDeliverySummary.onTargetCount} on target · ${scopeDeliverySummary.overDeliveredCount} over-delivered · ${scopeDeliverySummary.underDeliveredCount} under-delivered).`
                        : `${clientState.services.filter((s) => s.contracted > 0 && s.delivered >= s.contracted).length}/${clientState.services.filter((s) => s.contracted > 0).length} contracted services fully delivered.`
                      : p.key === "commercial"
                        ? `Financial health · Task yield: ${scopePct}% (${scopeDeliveredUnits}/${scopePlannedUnits ?? 0} units) · ${workload.outOfScopeRequests} extra request(s).`
                        : p.key === "relationship"
                          ? "Client experience · Client satisfaction, sentiment, trust, complaints & retention risk."
                          : "Operational discipline · Response SLA, follow-up compliance, MOMs, action closure & handoffs.";
                return (
                  <Link
                    key={p.key}
                    href={`/clients/${clientState.id}/health/${p.key}`}
                    className="group block rounded-xl border border-paper-border bg-paper-soft/40 p-3 transition-all duration-150 hover:border-ink hover:bg-white hover:shadow-tactile-xs"
                  >
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                        <span>{p.label}</span>
                        <span className="font-mono text-[10px] font-normal text-ink-faint">
                          ({p.weight}%)
                        </span>
                        <ArrowRight
                          size={11}
                          className="text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        />
                      </span>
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
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <p className="text-[11px] text-ink-faint">{detailReason}</p>
                      <span className="shrink-0 font-mono text-[10px] font-semibold text-ink opacity-70 group-hover:opacity-100">
                        Open breakdown →
                      </span>
                    </div>
                  </Link>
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
                <strong className="text-ink">Scope &amp; delivery:</strong> {scopeDeliveredUnits}/{scopePlannedUnits ?? 0} deliverables completed ({scopePct}%)
                {scopeVariance > 0
                  ? ` — +${scopeVariance} unit(s) over-delivered.`
                  : workload.outOfScopeRequests > 0
                    ? ` with ${workload.outOfScopeRequests} out-of-scope request(s) flagged.`
                    : " — within monthly scope."}
              </li>
            </ul>
          </div>
        </div>

        {/* Right: workload + gaps */}
        <div className="space-y-6 lg:col-span-2">
          <div className="card card-pad">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold tracking-[-0.02em]">Scope delivery this month</h3>
              <Link
                href={`/clients/${clientState.id}/health/delivery`}
                className="font-mono text-[10px] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
              >
                Full view →
              </Link>
            </div>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <div className="tnum text-3xl font-bold tracking-tight">{scopePct}%</div>
                <div className="font-mono text-xs text-ink-faint">
                  {scopeDeliveredUnits} / {scopePlannedUnits ?? 0} planned deliverables
                </div>
              </div>
              {isOverDelivered ? (
                <span className="chip-green">Over-delivered</span>
              ) : isUnderDelivered ? (
                <span className="chip-amber"><AlertTriangle size={12} /> Under-delivered</span>
              ) : (
                <span className="chip-green">On scope</span>
              )}
            </div>
            <div className="mt-3"><Bar value={scopeDeliveredUnits} max={Math.max(1, scopePlannedUnits ?? 1)} over={scopeVariance > 0} /></div>

            {/* Brief status & service breakdown snippet */}
            {scopeDeliverySummary && (
              <div className="mt-3.5 space-y-2.5 rounded-xl border border-paper-border bg-paper-soft p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[11px]">
                  <span className="text-emerald-700 font-semibold">
                    {scopeDeliverySummary.onTargetCount} on target
                  </span>
                  <span className="text-amber-700 font-semibold">
                    {scopeDeliverySummary.overDeliveredCount} over
                  </span>
                  <span className="text-red-700 font-semibold">
                    {scopeDeliverySummary.underDeliveredCount} behind
                  </span>
                </div>
                {scopeDeliverySummary.byService && scopeDeliverySummary.byService.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {scopeDeliverySummary.byService.map((row) => (
                      <div
                        key={row.service}
                        className="flex items-center justify-between rounded-lg border border-paper-border bg-white px-2.5 py-1.5 font-mono text-[11px]"
                      >
                        <span className="font-semibold text-ink">{row.service}</span>
                        <span className="tnum text-ink-muted">
                          {row.completed}/{row.planned ?? "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {scopeDeliverySummary.laggingTasks && scopeDeliverySummary.laggingTasks.length > 0 && (
                  <div className="border-t border-paper-line pt-2 text-[11px] text-ink-muted">
                    <span className="font-semibold text-ink">Behind:</span>{" "}
                    {scopeDeliverySummary.laggingTasks.join(" · ")}
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-ink-faint">Delivery variance</span>
              <span className="tnum font-mono font-semibold text-ink">
                {scopeVariance > 0
                  ? `+${scopeVariance} over-delivered`
                  : scopeVariance < 0
                    ? `${Math.abs(scopeVariance)} remaining`
                    : "On target"}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-ink-faint">Remaining headroom</span>
              <HealthMetricTrend value={headroomPct} decimals={0} badge />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="text-ink-faint">Out-of-scope requests</span>
              <span className="tnum font-semibold">{workload.outOfScopeRequests} request(s)</span>
            </div>
            {workload.repeatedOutOfScope.length > 0 && (
              <div className="mt-3 rounded-xl border border-paper-border bg-paper-soft px-3 py-2.5 text-xs">
                Repeated request: <span className="font-semibold">{workload.repeatedOutOfScope[0].count}× {workload.repeatedOutOfScope[0].service}</span> — strongest upsell signal.
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="text-base font-bold tracking-[-0.02em]">Extra requests</h3>
            <p className="mt-0.5 text-xs text-ink-faint">Toggle in-scope vs out-of-scope — repeat requests trigger upsell signals.</p>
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
                    <span className="font-mono text-[10px] uppercase text-ink-faint">
                      {r.service} · {r.date}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Service usage, gaps & team expansion plan */}
      <div className="mt-6 card card-pad">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-[-0.02em]">Service usage and gaps</h3>
            <p className="mt-0.5 max-w-3xl text-xs text-ink-faint">
              A delivery gap means contracted work is behind — it lowers health and is never pitched. An adoption gap or additional cross-sell (including GMB, ASO, and LLMs / AI Overviews / AI KPIs) forms the team&apos;s Upsell &amp; Cross-Sell plan.
            </p>
          </div>
          <Link href={`/scope?client=${clientState.id}`} className="group btn-ghost shrink-0 px-3 py-1.5 text-xs">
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
              {/* Additional pitchable capabilities not yet in core client services */}
              {(["gmb", "aso", "aisearch"] as ServiceKey[])
                .filter((k) => !gaps.some((g) => g.key === k))
                .map((k) => (
                  <tr key={k} className="bg-paper-soft/40">
                    <td className="py-3 pr-4">
                      <div className="font-semibold">{serviceLabel(k)}</div>
                      <div className="mt-0.5 max-w-sm text-[11px] text-ink-faint">
                        Not contracted yet — ready for team Cross-Sell plan.
                      </div>
                    </td>
                    <td className="py-3 pr-4 tnum text-ink-muted">—</td>
                    <td className="py-3 pr-4 tnum text-ink-muted">—</td>
                    <td className="py-3 pr-4 tnum text-ink-muted">1</td>
                    <td className="py-3">
                      <span className="chip-amber">Cross-sell ready · +1</span>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        {/* Team Expansion Plan: Competitor & Existing/Additional Upsell & Cross-Sell Opportunities */}
        {ops.length > 0 && (
          <div className="mt-6 border-t border-paper-line pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                  What can be pitched · Team expansion plan
                </div>
                <h4 className="mt-0.5 text-sm font-bold text-ink">
                  Upsell &amp; Cross-Sell Opportunities (Competitor + Existing/Additional Analysis)
                </h4>
              </div>
              <Link href="/opportunities" className="btn-secondary py-1.5 text-xs">
                Open full pipeline →
              </Link>
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {ops.map((o) => (
                <div
                  key={`${o.clientId}-${o.service}`}
                  className={clsx(
                    "rounded-xl border border-paper-border p-4 text-xs",
                    o.blocked ? "bg-paper-soft/60 opacity-85" : "bg-white"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={clsx(
                          "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase",
                          o.opportunityKind === "Upsell"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-purple-100 text-purple-800"
                        )}
                      >
                        {o.opportunityKind}
                      </span>
                      <span className="font-bold text-ink">{o.serviceLabel}</span>
                    </div>
                    <span className="font-mono font-bold text-ink tnum">
                      +{o.retainerLiftPct}% vs retainer
                    </span>
                  </div>

                  <div className="mt-2 space-y-1.5">
                    <div className="text-ink-muted">
                      <strong className="text-ink">Current:</strong> {o.currentState}
                    </div>
                    <div className="text-ink">
                      <strong>Plan:</strong> {o.recommendedPlan}
                    </div>
                    <div className="text-ink-faint">
                      <strong className="text-ink-muted">Performance trigger:</strong>{" "}
                      {o.performanceTrigger}
                    </div>
                    {o.competitorSignals.length > 0 && (
                      <div className="flex items-start gap-1.5 text-ink-faint">
                        <Globe size={12} className="mt-0.5 shrink-0" />
                        <span>{o.competitorSignals.join(" · ")}</span>
                      </div>
                    )}
                    {o.blocked && o.blockReason && (
                      <div className="font-medium text-amber-700">
                        Hold note: {o.blockReason}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Google Drive Folder & Live Master SEP */}
      <div className="mt-6">
        <ClientDrivePanel
          clientId={clientState.id}
          clientName={clientState.name}
          clientDomain={resolvedDomain}
          returnPath={`/clients/${clientState.id}`}
          value={{
            driveFolderId: clientState.dataSources?.driveFolderId ?? null,
            driveFolderUrl: clientState.dataSources?.driveFolderUrl ?? null,
            sheet: clientState.dataSources?.sheet ?? null,
            sheetId: clientState.dataSources?.sheetId ?? null,
            sheetUrl: clientState.dataSources?.sheetUrl ?? null,
          }}
          onChange={(next) => {
            setClientState((prev) => ({
              ...prev,
              dataSources: {
                ga4: prev.dataSources?.ga4 ?? null,
                gsc: prev.dataSources?.gsc ?? null,
                sheet: next.sheet,
                driveFolderId: next.driveFolderId,
                driveFolderUrl: next.driveFolderUrl,
                sheetId: next.sheetId,
                sheetUrl: next.sheetUrl,
              },
            }));
            router.refresh();
          }}
          onSynced={() => router.refresh()}
        />
      </div>

      {/* AI Executive Diagnosis */}
      <div className="mt-6 card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-ink" />
            <h3 className="text-base font-bold tracking-[-0.02em]">AI Account Diagnosis &amp; 7-Day Action Plan</h3>
          </div>
          <div className="flex items-center gap-2">
            {aiDiag && (
              <span className="rounded-full border border-paper-border bg-paper-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                {aiDiag.mode} · {aiDiag.cacheHit ? "Cached (₹0)" : `$${aiDiag.costUsd.toFixed(4)}`}
              </span>
            )}
            <button
              type="button"
              onClick={runAiDiagnosis}
              disabled={aiDiagLoading}
              className="btn-primary px-3.5 py-1.5 text-xs disabled:opacity-50"
            >
              <Sparkles size={13} /> {aiDiagLoading ? "Analyzing…" : aiDiag ? "Refresh Diagnosis" : "Generate AI Diagnosis"}
            </button>
          </div>
        </div>
        {aiDiag ? (
          <div className="mt-3 whitespace-pre-wrap rounded-xl border border-paper-border bg-paper-soft p-4 text-xs leading-relaxed text-ink">
            {aiDiag.text}
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-ink-faint">
            Synthesizes {clientState.name}&apos;s health score, 3-pillar blockers, scope delivery, and next moves (uses connected Gemini/Claude/OpenAI key or 0-token Pulse Brain fallback).
          </p>
        )}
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <FileText size={16} className="text-ink" />
            <h3 className="text-base font-bold tracking-[-0.02em]">Draft</h3>
            <span className="ml-1 text-xs text-ink-faint">AI writes this from the facts above — human approval required before sending.</span>
          </div>
          <div className="flex items-center gap-2">
            {aiDraftMeta && (
              <span className="rounded-full border border-paper-border bg-paper-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted">
                {aiDraftMeta.mode} · {aiDraftMeta.cacheHit ? "Cached" : `$${aiDraftMeta.costUsd.toFixed(4)}`}
              </span>
            )}
            <button
              type="button"
              onClick={runAiDraft}
              disabled={aiDraftLoading}
              className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-50"
            >
              <Sparkles size={13} /> {aiDraftLoading ? "Drafting…" : "Polish with AI"}
            </button>
          </div>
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

      {editOpen && (
        <EditProjectModal
          client={clientState}
          managers={managers}
          canViewRetainer={canViewRetainer}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setClientState(updated);
            const nextDomain = getClientDomain(updated);
            if (nextDomain) setSerpDomain(nextDomain);
            setDraftText(null);
            setEditOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

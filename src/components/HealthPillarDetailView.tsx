"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import clsx from "clsx";
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Layers,
  MessageSquare,
  Save,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Globe,
  ShieldAlert,
} from "lucide-react";
import {
  BGO_VS_AM_OWNERSHIP,
  COMMUNICATION_KPIS,
  COMMUNICATION_KRAS,
  FIVE_BUCKET_FRAMEWORK,
  RELATIONSHIP_KPIS,
  RELATIONSHIP_KRAS,
  RELATIONSHIP_VS_COMMUNICATION_BOUNDARIES,
  computeCommunicationMetrics,
  createDefaultCommunicationTracking,
  createDefaultRelationshipTracking,
  type ClientCommunicationTracking,
  type ClientRelationshipTracking,
} from "@/lib/healthFramework";
import type {
  AccountManager,
  Client,
  ForecastResult,
  Gap,
  HealthResult,
  Opportunity,
  WorkloadResult,
} from "@/lib/types";
import type {
  BgoDimensionScore,
  BlueprintHealthEvaluation,
  ImplementationItem,
  ImplementationPillarSummary,
} from "@/lib/blueprintHealth";
import type {
  AuditLogEntry,
  ClientAuthoritySnapshot,
  ClientCommunicationRecord,
  CompetitorBenchmark,
  HandoffAlert,
  Radar37Snapshot,
  ServiceHealthEntry,
  TeamWorkflowTask,
} from "@/lib/opsTypes";
import type { KeywordProjectionInput } from "@/lib/keywordForecast";
import type { WowMomReport } from "@/lib/wowMom";
import type { RedditChannelMetrics } from "@/lib/data/sepDetails";
import type {
  ScopeImplementationImpact,
  ScopePlanItem,
  ScopeSummary,
} from "@/lib/scopeMaster";
import type { Outcome } from "@/lib/store";
import { formatINR } from "@/lib/money";
import { computeClicksTrendPct, computeTargetDeltaPct } from "@/lib/trends";
import { PageHeader } from "./PageHeader";
import { Bar, HealthChip, HealthMetricTrend, StatTile, Tag } from "./ui";

export const HEALTH_PILLARS = [
  "performance",
  "relationship",
  "delivery",
  "communication",
  "commercial",
] as const;

export type HealthPillarKey = (typeof HEALTH_PILLARS)[number];

const PILLAR_META: Record<
  HealthPillarKey,
  { label: string; kicker: string; subtitle: string; icon: typeof TrendingUp }
> = {
  performance: {
    label: "Performance KPIs",
    kicker: "Health pillar · 30% weight",
    subtitle:
      "Every tracked KPI across SEO, LLMs / AI Overviews (GEO), Reddit, Authority, Keywords, and Service Health.",
    icon: TrendingUp,
  },
  relationship: {
    label: "Relationship & Alignment KPIs",
    kicker: "Health pillar · 25% weight",
    subtitle:
      "Client satisfaction, expectation management, proactive ownership, client-side approvals, and stakeholder signals.",
    icon: Users,
  },
  delivery: {
    label: "Delivery & Execution Control",
    kicker: "Health pillar · 20% weight",
    subtitle:
      "Manager view across Scope Master deliverables, service/bucket completion, QC workflows, implementation queue, and SEP alignment.",
    icon: Layers,
  },
  communication: {
    label: "Communication & Governance KPIs",
    kicker: "Health pillar · 15% weight",
    subtitle:
      "Communication cadence, follow-up closure, reporting governance, SLA alerts, and draft/sent comms trail.",
    icon: MessageSquare,
  },
  commercial: {
    label: "Commercial & Task Profitability",
    kicker: "Health pillar · 10% weight",
    subtitle:
      "Retainer profitability, yield per planned vs delivered task, over-delivery leakage, out-of-scope asks, and monetizable plans.",
    icon: Wallet,
  },
};

function formatDeltaPct(cur: number | null, prev: number | null, invertTrend?: boolean): string {
  if (cur === null || prev === null || prev === 0) return "—";
  const pct = Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
  const sign = pct > 0 ? "+" : "";
  if (invertTrend) return `${sign}${pct}% (rank)`;
  return `${sign}${pct}%`;
}

export function HealthPillarDetailView(props: {
  pillar: HealthPillarKey;
  client: Client;
  managers: AccountManager[];
  canViewRetainer?: boolean;
  activeRole?: string;
  relationshipTracking?: ClientRelationshipTracking;
  communicationTracking?: ClientCommunicationTracking;
  health: HealthResult;
  forecast: ForecastResult;
  workload: WorkloadResult;
  gaps: Gap[];
  opportunities: Opportunity[];
  blueprintHealth: BlueprintHealthEvaluation;
  scopeSummary: ScopeSummary | null;
  scopeItems: ScopePlanItem[];
  scopeImplementations: ScopeImplementationImpact[];
  wowMomReports: WowMomReport[];
  radar37: Radar37Snapshot | null;
  reddit: RedditChannelMetrics | null;
  authority: ClientAuthoritySnapshot | null;
  keywords: KeywordProjectionInput[];
  serviceHealth: ServiceHealthEntry[];
  bgoDimensions: BgoDimensionScore[];
  implementationItems: ImplementationItem[];
  implementationSummary: ImplementationPillarSummary;
  workflowTasks: TeamWorkflowTask[];
  handoffAlerts: HandoffAlert[];
  communicationLogs: ClientCommunicationRecord[];
  competitors: CompetitorBenchmark[];
  auditLogs: AuditLogEntry[];
  outcomes: Outcome[];
}) {
  const {
    pillar,
    client,
    health,
    forecast,
    workload,
    gaps,
    opportunities,
    scopeSummary,
    scopeItems,
    wowMomReports,
    radar37,
    reddit,
    authority,
    keywords,
    serviceHealth,
    bgoDimensions,
    implementationItems,
    implementationSummary,
    workflowTasks,
    handoffAlerts,
    communicationLogs,
    competitors,
    auditLogs,
    outcomes,
    canViewRetainer = true,
    activeRole = "Founder",
  } = props;

  const router = useRouter();
  const [relState, setRelState] = useState<ClientRelationshipTracking>(
    () =>
      props.relationshipTracking ??
      createDefaultRelationshipTracking(client.manager.relationship)
  );
  const [commState, setCommState] = useState<ClientCommunicationTracking>(
    () =>
      props.communicationTracking ??
      createDefaultCommunicationTracking(client.manager.communication)
  );
  const [savingRel, setSavingRel] = useState(false);
  const [savingComm, setSavingComm] = useState(false);
  const [relSavedMsg, setRelSavedMsg] = useState<string | null>(null);
  const [commSavedMsg, setCommSavedMsg] = useState<string | null>(null);
  const [alertsState, setAlertsState] = useState<HandoffAlert[]>(handoffAlerts);
  const [togglingAlertId, setTogglingAlertId] = useState<string | null>(null);

  async function toggleSlaAlert(alertId: string) {
    setTogglingAlertId(alertId);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resolve_alert", id: alertId }),
      });
      if (res.ok) {
        setAlertsState((prev) =>
          prev.map((a) => (a.id === alertId ? { ...a, resolved: !a.resolved } : a))
        );
        router.refresh();
      }
    } finally {
      setTogglingAlertId(null);
    }
  }

  const commMetrics = useMemo(
    () => computeCommunicationMetrics(commState),
    [commState]
  );

  const avgRelKpiScore = useMemo(() => {
    const vals = RELATIONSHIP_KPIS.map((k) => relState.kpiScores[k.key]).filter(
      (v) => typeof v === "number"
    );
    return vals.length
      ? Math.round(vals.reduce((s, n) => s + n, 0) / vals.length)
      : client.manager.relationship;
  }, [relState.kpiScores, client.manager.relationship]);

  const completedRelKrasCount = useMemo(
    () => RELATIONSHIP_KRAS.filter((k) => Boolean(relState.completedKras[k.key])).length,
    [relState.completedKras]
  );

  const completedCommKrasCount = useMemo(
    () => COMMUNICATION_KRAS.filter((k) => Boolean(commState.completedKras[k.key])).length,
    [commState.completedKras]
  );

  async function saveRelationshipTracking(next: ClientRelationshipTracking) {
    setSavingRel(true);
    setRelSavedMsg(null);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_relationship_kpis",
          clientId: client.id,
          tracking: next,
        }),
      });
      if (!res.ok) throw new Error("Failed to save Relationship KPIs");
      setRelSavedMsg("Saved Relationship KPIs & KRAs.");
      router.refresh();
    } catch (err) {
      setRelSavedMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSavingRel(false);
    }
  }

  async function saveCommunicationTracking(next: ClientCommunicationTracking) {
    setSavingComm(true);
    setCommSavedMsg(null);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_communication_kpis",
          clientId: client.id,
          tracking: next,
        }),
      });
      if (!res.ok) throw new Error("Failed to save Communication KPIs");
      setCommSavedMsg("Saved Communication SLA formulas & KRAs.");
      router.refresh();
    } catch (err) {
      setCommSavedMsg(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSavingComm(false);
    }
  }

  const bucketDef = FIVE_BUCKET_FRAMEWORK[pillar];

  const meta = PILLAR_META[pillar];
  const Icon = meta.icon;
  const currentParam =
    health.params.find((p) => p.key === pillar) ?? health.params[0];

  const latestClicks = client.history.at(-1)?.clicks ?? 0;
  const targetGapPct = computeTargetDeltaPct(client.history, client.monthlyTarget);
  const clicksTrendPct = computeClicksTrendPct(client.history);

  // Commercial calculations strictly by deliverables/tasks (zero hours)
  const retainerInr = formatINR(client.retainer, client.currency);
  const revPerPlanned =
    workload.plannedUnits > 0
      ? Math.round(client.retainer / workload.plannedUnits)
      : null;
  const revPerDelivered =
    workload.deliveredUnits > 0
      ? Math.round(client.retainer / workload.deliveredUnits)
      : null;
  const contractedRunRate = client.services.reduce(
    (s, svc) => s + svc.contracted * svc.pricePerUnit,
    0
  );
  const deliveredEquivValue = client.services.reduce(
    (s, svc) => s + svc.delivered * svc.pricePerUnit,
    0
  );
  const unbilledOverDeliveredValue = Math.max(
    0,
    deliveredEquivValue - contractedRunRate
  );

  const profitabilityVerdict =
    workload.deliveryStatus === "over" || workload.outOfScopeRequests >= 2
      ? {
          label: "Yield compressing (Over-delivery / Extra asks)",
          tone: "badge-amber",
          note: `${workload.deliveredUnits}/${workload.plannedUnits} tasks delivered (+${Math.max(0, workload.varianceUnits)} over) and ${workload.outOfScopeRequests} out-of-scope request(s). Convert extra scope into paid retainers.`,
        }
      : workload.deliveryStatus === "under"
        ? {
            label: "Under-delivered — Retention risk",
            tone: "badge-red",
            note: `Only ${workload.deliveredUnits}/${workload.plannedUnits} planned tasks completed (${Math.round(workload.usedPct * 100)}%). Close execution gap before renewal or upsell.`,
          }
        : {
            label: "Profitable — Healthy delivery margin",
            tone: "badge-green",
            note: `Deliverables (${workload.deliveredUnits}/${workload.plannedUnits}) track cleanly inside monthly retainer economics.`,
          };

  const relationshipDims = bgoDimensions.filter((d) =>
    ["client_satisfaction", "expectation_scope", "proactive_ownership"].includes(
      d.key
    )
  );
  const communicationDims = bgoDimensions.filter((d) =>
    [
      "communication_management",
      "follow_ups_closure",
      "meeting_governance",
      "documentation_hygiene",
    ].includes(d.key)
  );

  return (
    <div className="animate-fade-in">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/clients/${client.id}`}
          className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink-muted hover:text-ink"
        >
          <ArrowLeft size={14} /> Back to {client.name}
        </Link>
        <div className="flex items-center gap-2">
          <HealthChip band={health.band} />
          <span className="font-mono text-xs font-semibold text-ink tnum">
            Overall Health: {health.score}/100
          </span>
        </div>
      </div>

      <PageHeader
        kicker={`${client.name} · ${meta.kicker}`}
        title={meta.label}
        description={meta.subtitle}
        right={
          <div className="flex items-center gap-3 rounded-2xl border border-paper-border bg-white px-4 py-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-white">
              <Icon size={17} />
            </span>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                Pillar score
              </div>
              <div className="tnum text-xl font-bold text-ink">
                {currentParam?.score !== null ? `${currentParam.score}/100` : "Not entered"}
              </div>
            </div>
          </div>
        }
      />

      {/* 5-Pillar Switcher Bar */}
      <div className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-paper-border bg-white p-2">
        {HEALTH_PILLARS.map((key) => {
          const p = health.params.find((x) => x.key === key);
          const active = key === pillar;
          return (
            <Link
              key={key}
              href={`/clients/${client.id}/health/${key}`}
              className={clsx(
                "flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                active
                  ? "bg-ink text-white shadow-tactile-xs"
                  : "text-ink-muted hover:bg-paper-soft hover:text-ink"
              )}
            >
              <span className="capitalize">{key}</span>
              <span
                className={clsx(
                  "rounded-md px-1.5 py-0.5 font-mono text-[10px] tnum",
                  active
                    ? "bg-white/15 text-white"
                    : "bg-paper-soft text-ink-faint"
                )}
              >
                {p?.score !== null && p?.score !== undefined ? `${p.score}/100` : "N/A"} · {p?.weight ?? 0}%
              </span>
            </Link>
          );
        })}
      </div>

      {/* 5-Bucket Framework Mapping Banner */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-paper-border bg-paper-soft px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-ink">{bucketDef.dimensionCategory}</span>
          <span className="font-semibold text-ink">{bucketDef.focus}</span>
          <span className="text-ink-faint">· Owners: {bucketDef.owners}</span>
        </div>
        <div className="font-mono text-[11px] text-ink-muted">
          Maps to higher-level pillar: <strong className="text-ink">{bucketDef.higherLevelPillar}</strong>
        </div>
      </div>

      {/* ═══════════════ PILLAR 1: PERFORMANCE ═══════════════ */}
      {pillar === "performance" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Latest monthly clicks"
              value={latestClicks.toLocaleString()}
              sub={`Target ${client.monthlyTarget.toLocaleString()}`}
              trend={targetGapPct}
              trendLabel="vs target"
              emphasis
            />
            <StatTile
              label="6M forecast (next mo)"
              value={forecast.forecast.toLocaleString()}
              sub={`90% CI: ${forecast.lower.toLocaleString()}–${forecast.upper.toLocaleString()}`}
              trend={clicksTrendPct}
              trendLabel="MoM"
            />
            <StatTile
              label="Radar37 AI Visibility"
              value={
                radar37?.aiVisibilityPct !== null && radar37?.aiVisibilityPct !== undefined
                  ? `${radar37.aiVisibilityPct}%`
                  : "—"
              }
              sub={
                radar37
                  ? `${radar37.promptsCiting ?? 0}/${radar37.promptsTracking ?? 0} prompts citing brand`
                  : "Connect Radar37 MCP"
              }
            />
            <StatTile
              label="Domain Authority / DR"
              value={
                authority
                  ? `DA ${authority.da ?? "—"} · DR ${authority.dr ?? "—"}`
                  : "—"
              }
              sub={
                authority
                  ? `${authority.referringDomains?.toLocaleString() ?? "—"} referring domains`
                  : "No authority baseline"
              }
            />
          </div>

          {/* Service Health Matrix across defined services */}
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold tracking-tight">
                  Service-wise KPI &amp; Health Matrix
                </h2>
                <p className="text-xs text-ink-faint">
                  Health score, planned vs delivered cadence, and owner across every tracked marketing service.
                </p>
              </div>
              <Link href="/reports" className="btn-secondary py-1.5 text-xs">
                Full reports &amp; PPTX →
              </Link>
            </div>
            {serviceHealth.length === 0 ? (
              <p className="text-xs text-ink-faint">
                No per-service KPI matrix entries logged yet for {client.name}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                      <th className="py-2.5 pr-4">Service</th>
                      <th className="py-2.5 pr-4">Owner</th>
                      <th className="py-2.5 pr-4">Scope summary</th>
                      <th className="py-2.5 pr-4 text-right">Delivered / Planned</th>
                      <th className="py-2.5 pr-4 text-right">Health Score</th>
                      <th className="py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {serviceHealth.map((s) => (
                      <tr key={s.service}>
                        <td className="py-3 pr-4 font-semibold text-ink">{s.service}</td>
                        <td className="py-3 pr-4 text-ink-muted">{s.owner}</td>
                        <td className="py-3 pr-4 text-ink-muted">{s.scopeSummary}</td>
                        <td className="py-3 pr-4 text-right font-mono tnum">
                          {s.deliveredQty}/{s.plannedQty}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono font-semibold tnum">
                          {s.healthScore !== null ? `${s.healthScore}/100` : "—"}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={clsx(
                              "badge",
                              s.status === "Healthy"
                                ? "badge-green"
                                : s.status === "At Risk"
                                  ? "badge-red"
                                  : "badge-amber"
                            )}
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* All WOW & MOM Service KPIs */}
          <div className="grid gap-6 lg:grid-cols-2">
            {wowMomReports.map((rep) => (
              <div key={rep.id} className="card p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <span className="badge badge-ink">{rep.cadence}</span>
                    <h3 className="mt-1.5 text-sm font-bold text-ink">
                      {rep.currentPeriodLabel} vs {rep.previousPeriodLabel}
                    </h3>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                        <th className="py-2 pr-3">KPI Metric</th>
                        <th className="py-2 pr-3">Section</th>
                        <th className="py-2 pr-3 text-right">Previous</th>
                        <th className="py-2 pr-3 text-right">Current</th>
                        <th className="py-2 text-right">Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {rep.kpis.map((k, idx) => (
                        <tr key={`${rep.id}-${idx}`}>
                          <td className="py-2 pr-3 font-medium text-ink">{k.metric}</td>
                          <td className="py-2 pr-3 text-ink-faint">{k.section}</td>
                          <td className="py-2 pr-3 text-right font-mono tnum text-ink-muted">
                            {k.previousValue?.toLocaleString() ?? "—"}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono font-semibold tnum text-ink">
                            {k.currentValue?.toLocaleString() ?? "—"}
                          </td>
                          <td className="py-2 text-right font-mono tnum">
                            {formatDeltaPct(k.currentValue, k.previousValue, k.invertTrend)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            {wowMomReports.length === 0 && (
              <div className="card p-5 lg:col-span-2 text-xs text-ink-faint">
                No WOW or MOM KPI sheets extracted for {client.name} yet. Sync from Master SEP or Upload KPI sheet.
              </div>
            )}
          </div>

          {/* Radar 37 GEO & AI Visibility + SLA Performance (moved from Team Ops) */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={15} className="text-ink" />
                  <h3 className="text-sm font-bold text-ink">
                    Radar 37 GEO &amp; AI Visibility KPIs
                  </h3>
                </div>
                <Tag>{radar37?.sourceLabel ?? "Radar37 MCP"}</Tag>
              </div>
              {!radar37 || radar37.aiVisibilityPct === null ? (
                <div className="space-y-2.5 text-xs text-ink-faint">
                  <p>
                    No Radar 37 metrics populated for {client.name} yet.
                  </p>
                  <div className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5 font-mono text-[11px] text-ink-soft">
                    Radar 37 MCP endpoint: <strong className="text-ink">https://app.aham37.com/mcp</strong> ·{" "}
                    <Link href="/settings" className="font-semibold text-ink underline">
                      Authorize / Test in Settings →
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  {[
                    { label: "AI Visibility %", val: `${radar37.aiVisibilityPct ?? "—"}%` },
                    { label: "Visibility Score", val: radar37.visibilityScore ?? "—" },
                    { label: "Share of Voice %", val: `${radar37.shareOfVoicePct ?? "—"}%` },
                    { label: "Prompts Tracking", val: radar37.promptsTracking ?? "—" },
                    { label: "Prompts Citing Site", val: radar37.promptsCiting ?? "—" },
                    { label: "Prompts Mentioning", val: radar37.promptsMentioning ?? "—" },
                    { label: "Brand Mentions", val: radar37.brandMentions ?? "—" },
                    { label: "Website Citations", val: radar37.websiteCitations ?? "—" },
                    { label: "Unique Cited Pages", val: radar37.uniqueCitedPages ?? "—" },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl border border-paper-border bg-paper-soft/70 p-2.5"
                    >
                      <div className="font-mono text-[9px] uppercase tracking-wider text-ink-faint">
                        {m.label}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-bold tnum text-ink">
                        {m.val}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5 text-xs">
                <div className="font-semibold text-ink">Reddit Marketing Performance</div>
                {reddit && reddit.contracted ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      Threads live: <strong className="tnum">{reddit.threadsLive}/{reddit.threadsPlannedMonthly}</strong>
                    </div>
                    <div>
                      Comments live: <strong className="tnum">{reddit.commentsLive}/{reddit.commentsPlannedMonthly}</strong>
                    </div>
                    <div className="col-span-2 text-ink-faint">
                      Communities: {reddit.topCommunities.join(", ")}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-ink-faint">Reddit channel not contracted.</p>
                )}
              </div>

              {authority && (
                <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5 text-xs">
                  <div className="font-semibold text-ink">Authority &amp; Technical Speed</div>
                  <div className="mt-2 flex flex-wrap gap-4 font-mono">
                    <span>DA: <strong>{authority.da ?? "—"}</strong></span>
                    <span>DR: <strong>{authority.dr ?? "—"}</strong></span>
                    <span>Spam Score: <strong>{authority.spamScore ?? "—"}%</strong></span>
                    <span>Mobile PSI: <strong>{authority.pageSpeedMobile ?? "—"}</strong></span>
                    <span>Desktop PSI: <strong>{authority.pageSpeedDesktop ?? "—"}</strong></span>
                  </div>
                </div>
              )}
            </div>

            {/* SLA Alerts & SLA Adherence inside Client Health -> Performance */}
            <div className="space-y-6">
              <div className="card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      SLA Adherence &amp; Performance SLA Alerts
                    </h3>
                    <p className="text-[11px] text-ink-faint">
                      Response SLA, follow-up compliance, and live SLA breach alerts for {client.name}.
                    </p>
                  </div>
                  <Link
                    href={`/clients/${client.id}/health/communication`}
                    className="font-mono text-[11px] font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                  >
                    Edit SLA counters →
                  </Link>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <div className="rounded-xl border border-paper-border bg-paper-soft p-2.5">
                    <div className="font-mono text-[9px] uppercase text-ink-faint">Response SLA</div>
                    <div className="mt-0.5 font-mono text-base font-bold tnum text-ink">
                      {commMetrics.responseSlaPct ?? "—"}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-paper-border bg-paper-soft p-2.5">
                    <div className="font-mono text-[9px] uppercase text-ink-faint">Ack SLA</div>
                    <div className="mt-0.5 font-mono text-base font-bold tnum text-ink">
                      {commMetrics.ackSlaPct ?? "—"}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-paper-border bg-paper-soft p-2.5">
                    <div className="font-mono text-[9px] uppercase text-ink-faint">Follow-up SLA</div>
                    <div className="mt-0.5 font-mono text-base font-bold tnum text-ink">
                      {commMetrics.followUpCompliancePct ?? "—"}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-paper-border bg-paper-soft p-2.5">
                    <div className="font-mono text-[9px] uppercase text-ink-faint">Report SLA</div>
                    <div className="mt-0.5 font-mono text-base font-bold tnum text-ink">
                      {commMetrics.reportingTimelinessPct ?? "—"}%
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {alertsState.filter((a) => a.type === "am_sla_breach" || /sla/i.test(a.message)).length === 0 ? (
                    <div className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5 text-xs text-ink-faint">
                      No open SLA breach alerts for {client.name}.
                    </div>
                  ) : (
                    alertsState
                      .filter((a) => a.type === "am_sla_breach" || /sla/i.test(a.message))
                      .map((alert) => (
                        <div
                          key={alert.id}
                          className={clsx(
                            "flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs",
                            alert.resolved
                              ? "border-paper-border bg-paper-soft/50 opacity-60"
                              : "border-red-200 bg-red-50/40"
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-mono text-[10px] font-semibold uppercase text-ink-faint">
                              {alert.owner} · {alert.detectedAt}
                            </div>
                            <p className="mt-0.5 font-medium text-ink">{alert.message}</p>
                          </div>
                          <button
                            type="button"
                            disabled={togglingAlertId === alert.id}
                            onClick={() => toggleSlaAlert(alert.id)}
                            className="btn-ghost px-2.5 py-1 text-xs"
                          >
                            <CheckCircle2 size={12} />
                            {alert.resolved ? "Reopen" : "Resolve"}
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </div>

            <div className="card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-ink">
                  Tracked Keywords &amp; AI Overview Presence ({keywords.length})
                </h3>
              </div>
              {keywords.length === 0 ? (
                <p className="text-xs text-ink-faint">No tracked keywords loaded for {client.name}.</p>
              ) : (
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                        <th className="py-2 pr-3">Keyword</th>
                        <th className="py-2 pr-3 text-right">Volume</th>
                        <th className="py-2 pr-3 text-right">Pos</th>
                        <th className="py-2 text-right">AIO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {keywords.slice(0, 15).map((kw, i) => (
                        <tr key={i}>
                          <td className="py-2 pr-3 font-medium text-ink">{kw.keyword}</td>
                          <td className="py-2 pr-3 text-right font-mono tnum">
                            {kw.searchVolume?.toLocaleString() ?? "—"}
                          </td>
                          <td className="py-2 pr-3 text-right font-mono tnum">
                            {kw.currentRank ?? "—"}
                          </td>
                          <td className="py-2 text-right">
                            {kw.hasAiOverview ? (
                              <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-800">
                                AIO
                              </span>
                            ) : (
                              <span className="text-ink-faint">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ PILLAR 2: RELATIONSHIP ═══════════════ */}
      {pillar === "relationship" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Relationship Outcome Score"
              value={`${avgRelKpiScore}/100`}
              sub={`AM Score ${client.manager.relationship}/100 · ${client.accountManager}`}
              emphasis
            />
            <StatTile
              label="Sentiment & Stability"
              value={relState.sentiment}
              sub={`${relState.stability} · Risk: ${relState.retentionRiskLevel}`}
            />
            <StatTile
              label="Unresolved Complaints"
              value={`${relState.unresolvedComplaints}`}
              sub={`${completedRelKrasCount}/${RELATIONSHIP_KRAS.length} activity KRAs done`}
            />
            <StatTile
              label="Client-side Blockers"
              value={`${implementationItems.filter((i) => i.responsibleParty === "Client" && i.status !== "Implemented" && i.status !== "Verified").length}`}
              sub={`${handoffAlerts.filter((a) => !a.resolved).length} open handoff alerts`}
            />
          </div>

          {/* Activity vs Outcome Separation Callout */}
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-ink">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <strong>Distinction Rule (Zero Double-Counting):</strong> Relationship measures{" "}
              <em>client trust, satisfaction, sentiment, expectation alignment &amp; retention risk</em> (outcomes),
              never how many emails were sent (that belongs under <strong>Communication</strong>). Completing an activity KRA
              below records discipline, not automatic relationship health.
            </div>
          </div>

          {/* 10 Relationship Health KPIs */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">
                  10 Relationship Health KPIs (Outcome &amp; Experience)
                </h2>
                <p className="mt-0.5 text-xs text-ink-faint">
                  Primary owners: BGO + Account Manager · Score each outcome indicator independently (0–100).
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveRelationshipTracking(relState)}
                disabled={savingRel}
                className="btn-primary py-1.5 text-xs"
              >
                <Save size={13} />
                {savingRel ? "Saving…" : "Save KPIs & KRAs"}
              </button>
            </div>

            {relSavedMsg && (
              <p className="mt-2 font-mono text-xs text-emerald-700">{relSavedMsg}</p>
            )}

            {/* Quick qualitative controls */}
            <div className="mt-4 grid gap-3 rounded-xl border border-paper-border bg-paper-soft p-3.5 text-xs sm:grid-cols-4">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                  Client Sentiment
                </label>
                <select
                  value={relState.sentiment}
                  onChange={(e) =>
                    setRelState({
                      ...relState,
                      sentiment: e.target.value as ClientRelationshipTracking["sentiment"],
                    })
                  }
                  className="inp py-1.5 text-xs"
                >
                  <option value="Positive">Positive</option>
                  <option value="Neutral">Neutral</option>
                  <option value="Negative">Negative</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                  Stability Trend
                </label>
                <select
                  value={relState.stability}
                  onChange={(e) =>
                    setRelState({
                      ...relState,
                      stability: e.target.value as ClientRelationshipTracking["stability"],
                    })
                  }
                  className="inp py-1.5 text-xs"
                >
                  <option value="Improving">Improving</option>
                  <option value="Stable">Stable</option>
                  <option value="Deteriorating">Deteriorating</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                  Retention Risk
                </label>
                <select
                  value={relState.retentionRiskLevel}
                  onChange={(e) =>
                    setRelState({
                      ...relState,
                      retentionRiskLevel: e.target
                        .value as ClientRelationshipTracking["retentionRiskLevel"],
                    })
                  }
                  className="inp py-1.5 text-xs"
                >
                  <option value="Low">Low</option>
                  <option value="Watch">Watch</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                  Unresolved Complaints
                </label>
                <input
                  type="number"
                  min={0}
                  value={relState.unresolvedComplaints}
                  onChange={(e) =>
                    setRelState({
                      ...relState,
                      unresolvedComplaints: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="inp py-1.5 text-xs tnum"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {RELATIONSHIP_KPIS.map((kpi) => {
                const score = relState.kpiScores[kpi.key] ?? 75;
                return (
                  <div
                    key={kpi.key}
                    className="rounded-xl border border-paper-border bg-paper-soft/60 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{kpi.name}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          aria-label={kpi.name}
                          value={score}
                          onChange={(e) =>
                            setRelState({
                              ...relState,
                              kpiScores: {
                                ...relState.kpiScores,
                                [kpi.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                              },
                            })
                          }
                          className="w-14 rounded border border-paper-border bg-white px-2 py-0.5 text-right font-mono font-bold text-ink tnum"
                        />
                        <span className="font-mono text-[11px] text-ink-faint">/100</span>
                      </div>
                    </div>
                    <div className="mt-2">
                      <Bar value={score} />
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-muted">{kpi.description}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 8 Measurable Relationship KRAs + Governance Dimensions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-ink">
                    Detailed Relationship KRAs ({completedRelKrasCount}/{RELATIONSHIP_KRAS.length})
                  </h3>
                  <p className="text-[11px] text-ink-faint">
                    Activity execution tracked separately from relationship outcome scores.
                  </p>
                </div>
              </div>
              <ul className="mt-3 space-y-2 text-xs">
                {RELATIONSHIP_KRAS.map((kra) => {
                  const checked = Boolean(relState.completedKras[kra.key]);
                  return (
                    <li
                      key={kra.key}
                      className="flex items-start gap-2.5 rounded-xl border border-paper-border bg-paper-soft p-3"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setRelState({
                            ...relState,
                            completedKras: {
                              ...relState.completedKras,
                              [kra.key]: e.target.checked,
                            },
                          })
                        }
                        className="mt-0.5 h-4 w-4 accent-ink"
                      />
                      <div className="min-w-0 flex-1">
                        <div className={clsx("font-semibold", checked ? "text-ink" : "text-ink-muted")}>
                          {kra.activity}
                        </div>
                        <div className="text-[11px] text-ink-faint">{kra.completionCondition}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="space-y-6">
              <div className="card p-5">
                <h3 className="text-sm font-bold text-ink">
                  BGO vs Account Manager Role Ownership (Relationship)
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-paper-line font-mono text-[10px] uppercase text-ink-faint">
                        <th className="py-2 pr-3">Responsibility</th>
                        <th className="py-2 pr-3">BGO</th>
                        <th className="py-2">Account Manager</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {BGO_VS_AM_OWNERSHIP.filter((r) => r.bucket === "Relationship").map((row) => (
                        <tr key={row.responsibility}>
                          <td className="py-2 pr-3 font-medium text-ink">{row.responsibility}</td>
                          <td className="py-2 pr-3 font-mono text-ink-muted">{row.bgoRole}</td>
                          <td className="py-2 font-mono text-ink-muted">{row.accountManagerRole}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-sm font-bold text-ink">
                  BGO Relationship Governance Scores
                </h3>
                <div className="mt-3 space-y-3">
                  {(relationshipDims.length > 0 ? relationshipDims : bgoDimensions).map((d) => (
                    <div key={d.key} className="rounded-xl border border-paper-border bg-paper-soft p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">
                          {d.label}{" "}
                          <span className="font-mono text-[10px] text-ink-faint">
                            ({d.weightPct}% weight)
                          </span>
                        </span>
                        <span className="font-mono font-bold text-ink tnum">
                          {d.score !== null ? `${d.score}/100` : "Not scored"}
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <Bar value={d.score ?? 0} />
                      </div>
                      {d.notes && <p className="mt-1.5 text-[11px] text-ink-muted">{d.notes}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="text-sm font-bold text-ink">
                Client-side blockers &amp; pending approvals
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs">
                {implementationItems
                  .filter(
                    (i) =>
                      i.responsibleParty === "Client" ||
                      i.status === "Awaiting client approval" ||
                      i.status === "Rejected"
                  )
                  .slice(0, 8)
                  .map((i) => (
                    <li
                      key={i.id}
                      className="rounded-xl border border-paper-border bg-paper-soft p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">{i.recommendation}</span>
                        <span className="badge badge-amber">{i.status}</span>
                      </div>
                      {(i.blocker || i.delayReason) && (
                        <p className="mt-1 text-ink-muted">
                          {i.blocker ?? i.delayReason}
                        </p>
                      )}
                    </li>
                  ))}
                {implementationItems.filter(
                  (i) =>
                    i.responsibleParty === "Client" ||
                    i.status === "Awaiting client approval" ||
                    i.status === "Rejected"
                ).length === 0 && (
                  <li className="text-ink-faint">No pending client-side blockers recorded.</li>
                )}
              </ul>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-bold text-ink">
                Stakeholder Outcomes &amp; Governance Alerts
              </h3>
              <ul className="mt-3 space-y-2.5 text-xs">
                {handoffAlerts.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-xl border border-paper-border bg-paper-soft p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{a.message}</span>
                      <span
                        className={clsx(
                          "badge",
                          a.resolved
                            ? "badge-green"
                            : a.severity === "high"
                              ? "badge-red"
                              : "badge-amber"
                        )}
                      >
                        {a.resolved ? "Resolved" : a.severity}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-ink-faint">
                      Owner: {a.owner} · {a.detectedAt}
                    </div>
                  </li>
                ))}
                {outcomes.map((o) => (
                  <li
                    key={o.id}
                    className="rounded-xl border border-paper-border bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{o.action}</span>
                      <span className="badge badge-ink capitalize">{o.result}</span>
                    </div>
                    {o.note && <p className="mt-1 text-ink-muted">{o.note}</p>}
                  </li>
                ))}
                {handoffAlerts.length === 0 && outcomes.length === 0 && (
                  <li className="text-ink-faint">No relationship alerts or recent outcome entries logged.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ PILLAR 3: DELIVERY ═══════════════ */}
      {pillar === "delivery" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Scope completion"
              value={`${Math.round(workload.usedPct * 100)}%`}
              sub={`${workload.deliveredUnits}/${workload.plannedUnits} planned units`}
              emphasis
            />
            <StatTile
              label="Execution status mix"
              value={`${scopeSummary?.onTargetCount ?? 0} on · ${scopeSummary?.overDeliveredCount ?? 0} over`}
              sub={`${scopeSummary?.underDeliveredCount ?? 0} under-delivered tasks`}
            />
            <StatTile
              label="Agency Delivery (Impl)"
              value={
                implementationSummary.agencyDeliveryPct !== null
                  ? `${implementationSummary.agencyDeliveryPct}%`
                  : "—"
              }
              sub={`${implementationSummary.agencyDeliveredCount}/${implementationSummary.applicableItems} handed off`}
            />
            <StatTile
              label="Workflow QC & Rework"
              value={`${workflowTasks.length} tasks`}
              sub={`${workflowTasks.filter((t) => t.stage === "Rework").length} rework · ${workflowTasks.filter((t) => !t.inMasterSep).length} missing in SEP`}
            />
          </div>

          {/* Service & Bucket Breakdown */}
          {scopeSummary && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card p-5">
                <h2 className="text-sm font-bold text-ink">
                  Service-wise Scope Delivery (SEO · GEO · ASO · GMB · REDDIT · SCRUB)
                </h2>
                <div className="mt-3 space-y-3">
                  {Object.entries(scopeSummary.byService)
                    .filter(([, row]) => row.items > 0)
                    .map(([svc, row]) => (
                      <div key={svc} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-ink">
                            {svc}{" "}
                            <span className="font-normal text-ink-faint">
                              ({row.items} tasks)
                            </span>
                          </span>
                          <span className="font-mono font-semibold tnum">
                            {row.completed}/{row.planned ?? "N/A"} (
                            {row.completionRatePct !== null ? `${row.completionRatePct}%` : "N/A"})
                          </span>
                        </div>
                        <Bar value={row.completionRatePct ?? 0} />
                      </div>
                    ))}
                </div>
              </div>

              <div className="card p-5">
                <h2 className="text-sm font-bold text-ink">
                  Execution Bucket Breakdown
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {Object.entries(scopeSummary.byBucket)
                    .filter(([, b]) => b.items > 0)
                    .map(([bucket, b]) => (
                      <div
                        key={bucket}
                        className="rounded-xl border border-paper-border bg-paper-soft p-3 text-xs"
                      >
                        <div className="font-semibold text-ink">{bucket}</div>
                        <div className="mt-1 font-mono text-[11px] text-ink-muted tnum">
                          {b.completed}/{b.planned ?? "N/A"} (
                          {b.completionRatePct !== null ? `${b.completionRatePct}%` : "N/A"})
                        </div>
                        <div className="mt-1 flex gap-2 text-[10px] text-ink-faint">
                          {b.overDelivered > 0 && <span className="text-amber-700">{b.overDelivered} over</span>}
                          {b.underDelivered > 0 && <span className="text-red-700">{b.underDelivered} behind</span>}
                          {b.onTarget > 0 && <span className="text-emerald-700">{b.onTarget} on target</span>}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {/* Full Itemized Scope Master Table */}
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-ink">
                Monthly Scope Master Execution Log ({scopeItems.length} items)
              </h2>
              <Link href={`/scope?client=${client.id}`} className="btn-secondary py-1.5 text-xs">
                Manage in Scope Master →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2 pr-3">Task / Deliverable</th>
                    <th className="py-2 pr-3">Service</th>
                    <th className="py-2 pr-3 text-right">Planned</th>
                    <th className="py-2 pr-3 text-right">Completed</th>
                    <th className="py-2 pr-3">Owner</th>
                    <th className="py-2 pr-3">Due</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {scopeItems.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-ink">{item.activityName}</div>
                        <div className="text-[11px] text-ink-faint">{item.category}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{item.service}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tnum">
                        {item.plannedQuantity ?? "N/A"} {item.unit}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold tnum">
                        {item.completedQuantity ?? 0} {item.unit}
                      </td>
                      <td className="py-2.5 pr-3 text-ink-muted">{item.owner}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-faint">{item.dueDate}</td>
                      <td className="py-2.5 text-right">
                        <span className="badge badge-ink">{item.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Workflow QC + Implementation Queue + Audit */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="text-sm font-bold text-ink">
                Team Workflow, QC &amp; Master SEP Reconciliation ({workflowTasks.length})
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                {workflowTasks.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-paper-border bg-paper-soft p-3"
                  >
                    <div>
                      <div className="font-semibold text-ink">{w.title}</div>
                      <div className="text-[11px] text-ink-faint">
                        {w.assigneeName} ({w.assigneeRole}) · Rework: {w.reworkCount} ·{" "}
                        {w.inMasterSep ? "In SEP" : "Missing in SEP"}
                      </div>
                    </div>
                    <span className="badge badge-ink">{w.stage}</span>
                  </li>
                ))}
                {workflowTasks.length === 0 && (
                  <li className="text-ink-faint">No workflow QC tasks logged yet.</li>
                )}
              </ul>
            </div>

            <div className="card p-5">
              <h3 className="text-sm font-bold text-ink">
                Recent Delivery Audit Trail ({auditLogs.length})
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                {auditLogs.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-xl border border-paper-border bg-paper-soft p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{a.action}</span>
                      <span className="font-mono text-[10px] text-ink-faint">{a.timestamp}</span>
                    </div>
                    <div className="mt-1 text-ink-muted">
                      {a.previousValue} → <strong>{a.updatedValue}</strong> ({a.user})
                    </div>
                  </li>
                ))}
                {auditLogs.length === 0 && (
                  <li className="text-ink-faint">No recent audit logs recorded.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ PILLAR 4: COMMUNICATION ═══════════════ */}
      {pillar === "communication" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Response SLA Adherence"
              value={commMetrics.responseSlaPct !== null ? `${commMetrics.responseSlaPct}%` : "—"}
              sub={`Ack: ${commMetrics.ackSlaPct ?? "—"}% · ${commState.queriesResolvedInSla}/${commState.queriesTotal} resolved in SLA`}
              emphasis
            />
            <StatTile
              label="Follow-up Compliance"
              value={commMetrics.followUpCompliancePct !== null ? `${commMetrics.followUpCompliancePct}%` : "—"}
              sub={`${commState.followUpsOnTime}/${commState.followUpsDue} due follow-ups on time`}
            />
            <StatTile
              label="Action Item Closure"
              value={commMetrics.actionItemClosurePct !== null ? `${commMetrics.actionItemClosurePct}%` : "—"}
              sub={`${commState.actionsClosedOnTime}/${commState.actionsDue} closed by deadline`}
            />
            <StatTile
              label="Reporting Timeliness"
              value={commMetrics.reportingTimelinessPct !== null ? `${commMetrics.reportingTimelinessPct}%` : "—"}
              sub={`${commState.reportsSharedOnTime}/${commState.reportsDue} reports shared on time`}
            />
          </div>

          {/* Automated Formula Calculator + Acknowledgement vs Resolution Rule */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight">
                  Automated Communication SLA Formulas (Operational Discipline)
                </h2>
                <p className="mt-0.5 text-xs text-ink-faint">
                  Rule: Acknowledging a query and resolving a query are tracked separately · Formula composite: {commMetrics.compositeScore}/100.
                </p>
              </div>
              <button
                type="button"
                onClick={() => saveCommunicationTracking(commState)}
                disabled={savingComm}
                className="btn-primary py-1.5 text-xs"
              >
                <Save size={13} />
                {savingComm ? "Saving…" : "Save SLA Formulas & KRAs"}
              </button>
            </div>
            {commSavedMsg && (
              <p className="mt-2 font-mono text-xs text-emerald-700">{commSavedMsg}</p>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5 space-y-2">
                <div className="font-semibold text-ink">1. Query SLA (Ack vs Resolution)</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Total</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.queriesTotal}
                      onChange={(e) =>
                        setCommState({ ...commState, queriesTotal: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Ack</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.queriesAcknowledgedInSla}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          queriesAcknowledgedInSla: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Resolved</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.queriesResolvedInSla}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          queriesResolvedInSla: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                </div>
                <div className="font-mono text-[11px] text-ink-muted">
                  Ack: <strong>{commMetrics.ackSlaPct ?? 0}%</strong> · Resolved:{" "}
                  <strong>{commMetrics.responseSlaPct ?? 0}%</strong>
                </div>
              </div>

              <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5 space-y-2">
                <div className="font-semibold text-ink">2. Follow-up Compliance</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">On time</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.followUpsOnTime}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          followUpsOnTime: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Due</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.followUpsDue}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          followUpsDue: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                </div>
                <div className="font-mono text-[11px] text-ink-muted">
                  Compliance: <strong>{commMetrics.followUpCompliancePct ?? 0}%</strong>
                </div>
              </div>

              <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5 space-y-2">
                <div className="font-semibold text-ink">3. Action Item Closure</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Closed</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.actionsClosedOnTime}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          actionsClosedOnTime: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Due</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.actionsDue}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          actionsDue: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                </div>
                <div className="font-mono text-[11px] text-ink-muted">
                  Closure: <strong>{commMetrics.actionItemClosurePct ?? 0}%</strong>
                </div>
              </div>

              <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5 space-y-2">
                <div className="font-semibold text-ink">4. Reporting Timeliness</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Shared</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.reportsSharedOnTime}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          reportsSharedOnTime: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-ink-faint">Due</span>
                    <input
                      type="number"
                      min={0}
                      value={commState.reportsDue}
                      onChange={(e) =>
                        setCommState({
                          ...commState,
                          reportsDue: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="inp py-1 text-xs tnum"
                    />
                  </label>
                </div>
                <div className="font-mono text-[11px] text-ink-muted">
                  Timeliness: <strong>{commMetrics.reportingTimelinessPct ?? 0}%</strong>
                </div>
              </div>
            </div>
          </div>

          {/* 7 Communication Health KPIs */}
          <div className="card p-5">
            <h3 className="text-base font-bold tracking-tight">
              7 Communication Health KPIs
            </h3>
            <p className="mt-0.5 text-xs text-ink-faint">
              Measures operational responsiveness, SLA adherence, meeting governance, and coordination across SEO, delivery, BGO, and AM.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {COMMUNICATION_KPIS.map((kpi) => {
                const formulaVal =
                  kpi.key === "response_sla_adherence"
                    ? commMetrics.responseSlaPct
                    : kpi.key === "followup_compliance"
                      ? commMetrics.followUpCompliancePct
                      : kpi.key === "action_item_closure"
                        ? commMetrics.actionItemClosurePct
                        : kpi.key === "reporting_communication"
                          ? commMetrics.reportingTimelinessPct
                          : null;
                const displayScore = formulaVal ?? (commState.kpiScores[kpi.key] ?? 80);
                return (
                  <div
                    key={kpi.key}
                    className="rounded-xl border border-paper-border bg-paper-soft/60 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{kpi.name}</span>
                      {formulaVal !== null ? (
                        <span className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-800 tnum">
                          Auto {formulaVal}%
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={kpi.name}
                            value={displayScore}
                            onChange={(e) =>
                              setCommState({
                                ...commState,
                                kpiScores: {
                                  ...commState.kpiScores,
                                  [kpi.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                },
                              })
                            }
                            className="w-14 rounded border border-paper-border bg-white px-2 py-0.5 text-right font-mono font-bold text-ink tnum"
                          />
                          <span className="font-mono text-[11px] text-ink-faint">/100</span>
                        </div>
                      )}
                    </div>
                    <div className="mt-2">
                      <Bar value={displayScore} />
                    </div>
                    <p className="mt-1.5 text-[11px] text-ink-muted">{kpi.description}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 13 Communication KRAs + BGO/AM Ownership + Boundary Table */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="text-sm font-bold text-ink">
                13 Communication KRAs &amp; Completion Rules ({completedCommKrasCount}/{COMMUNICATION_KRAS.length})
              </h3>
              <ul className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1 text-xs">
                {COMMUNICATION_KRAS.map((kra) => {
                  const checked = Boolean(commState.completedKras[kra.key]);
                  return (
                    <li
                      key={kra.key}
                      className="flex items-start gap-2.5 rounded-xl border border-paper-border bg-paper-soft p-3"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setCommState({
                            ...commState,
                            completedKras: {
                              ...commState.completedKras,
                              [kra.key]: e.target.checked,
                            },
                          })
                        }
                        className="mt-0.5 h-4 w-4 accent-ink"
                      />
                      <div className="min-w-0 flex-1">
                        <div className={clsx("font-semibold", checked ? "text-ink" : "text-ink-muted")}>
                          {kra.activity}
                        </div>
                        <div className="text-[11px] text-ink-faint">{kra.completionCondition}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="space-y-6">
              <div className="card p-5">
                <h3 className="text-sm font-bold text-ink">
                  Role Ownership: BGO vs Account Manager
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-paper-line font-mono text-[10px] uppercase text-ink-faint">
                        <th className="py-2 pr-3">Responsibility</th>
                        <th className="py-2 pr-3">BGO</th>
                        <th className="py-2">Account Manager</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {BGO_VS_AM_OWNERSHIP.map((row) => (
                        <tr key={row.responsibility}>
                          <td className="py-2 pr-3 font-medium text-ink">{row.responsibility}</td>
                          <td className="py-2 pr-3 font-mono text-ink-muted">{row.bgoRole}</td>
                          <td className="py-2 font-mono text-ink-muted">{row.accountManagerRole}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card p-5">
                <h3 className="text-sm font-bold text-ink">
                  Relationship vs Communication Boundary (Zero Double-Counting)
                </h3>
                <div className="mt-3 max-h-60 overflow-y-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-paper-line font-mono text-[10px] uppercase text-ink-faint">
                        <th className="py-1.5 pr-3">Activity</th>
                        <th className="py-1.5 text-right">Bucket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {RELATIONSHIP_VS_COMMUNICATION_BOUNDARIES.map((b) => (
                        <tr key={b.activity}>
                          <td className="py-1.5 pr-3 text-ink-muted">{b.activity}</td>
                          <td className="py-1.5 text-right">
                            <span
                              className={clsx(
                                "rounded px-2 py-0.5 font-mono text-[10px] font-semibold",
                                b.bucket === "Communication"
                                  ? "bg-blue-100 text-blue-800"
                                  : "bg-purple-100 text-purple-800"
                              )}
                            >
                              {b.bucket}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">
              BGO Communication Dimensions &amp; Client Comms Queue ({communicationLogs.length})
            </h3>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {(communicationDims.length > 0 ? communicationDims : bgoDimensions).map((d) => (
                <div key={d.key} className="rounded-xl border border-paper-border bg-paper-soft p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">{d.label} ({d.weightPct}%)</span>
                    <span className="font-mono font-bold text-ink tnum">
                      {d.score !== null ? `${d.score}/100` : "Not scored"}
                    </span>
                  </div>
                  <div className="mt-1.5"><Bar value={d.score ?? 0} /></div>
                </div>
              ))}
            </div>
            <ul className="mt-4 space-y-2.5 text-xs">
              {communicationLogs.map((c) => (
                <li key={c.id} className="rounded-xl border border-paper-border bg-paper-soft p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="badge badge-ink">{c.channel}</span>
                      <span className="font-semibold text-ink">{c.subject}</span>
                    </div>
                    <span
                      className={clsx(
                        "badge",
                        c.status === "Sent"
                          ? "badge-green"
                          : c.status === "Approved & Queued"
                            ? "badge-ink"
                            : "badge-amber"
                      )}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-ink-muted">{c.draftBody}</p>
                </li>
              ))}
              {communicationLogs.length === 0 && (
                <li className="text-ink-faint">
                  No email/Teams/Slack communication drafts logged yet · {wowMomReports.length} WOW/MOM reports synced · {client.dataSources?.sheet ?? "Master SEP ready"}.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* ═══════════════ PILLAR 5: COMMERCIAL ═══════════════ */}
      {pillar === "commercial" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Monthly retainer"
              value={canViewRetainer ? retainerInr : "Locked"}
              sub={
                canViewRetainer
                  ? `${workload.deliveredUnits}/${workload.plannedUnits} tasks completed`
                  : `Authorities only (${activeRole})`
              }
              emphasis
            />
            <StatTile
              label="Rev / Planned Task"
              value={
                canViewRetainer
                  ? revPerPlanned !== null
                    ? formatINR(revPerPlanned, client.currency)
                    : "—"
                  : "Restricted"
              }
              sub={canViewRetainer ? "Baseline task yield inside scope" : `${workload.plannedUnits} planned tasks`}
            />
            <StatTile
              label="Rev / Delivered Task"
              value={
                canViewRetainer
                  ? revPerDelivered !== null
                    ? formatINR(revPerDelivered, client.currency)
                    : "—"
                  : `${Math.round(workload.usedPct * 100)}%`
              }
              sub={
                revPerPlanned !== null && revPerDelivered !== null && revPerDelivered < revPerPlanned
                  ? "Compressed by over-delivery"
                  : "Yield holding or stronger"
              }
            />
            <StatTile
              label="Extra / Unbilled Scope"
              value={`${workload.outOfScopeRequests} req`}
              sub={
                canViewRetainer && unbilledOverDeliveredValue > 0
                  ? `${formatINR(unbilledOverDeliveredValue, client.currency)} over-delivered value`
                  : `${Math.max(0, workload.varianceUnits)} over-delivered units`
              }
            />
          </div>

          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                  Task-based commercial verdict (zero hours)
                </div>
                <h2 className="mt-1 text-base font-bold text-ink">
                  {profitabilityVerdict.label}
                </h2>
                <p className="mt-1 text-xs text-ink-muted">{profitabilityVerdict.note}</p>
              </div>
              <span className={clsx("badge", profitabilityVerdict.tone)}>
                Score: {client.manager.commercial}/100
              </span>
            </div>
          </div>

          {/* Service commercial breakdown */}
          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">
              Service-wise Commercial Delivery vs Retainer Value
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2 pr-3">Service</th>
                    <th className="py-2 pr-3 text-right">Contracted</th>
                    <th className="py-2 pr-3 text-right">Delivered</th>
                    <th className="py-2 pr-3 text-right">Unit price</th>
                    <th className="py-2 pr-3 text-right">Contracted value</th>
                    <th className="py-2 text-right">Delivered equiv. value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {gaps.map((g) => {
                    const svc = client.services.find((s) => s.key === g.key);
                    const unitPrice = svc?.pricePerUnit ?? 0;
                    return (
                      <tr key={g.key}>
                        <td className="py-2.5 pr-3 font-semibold text-ink">{g.label}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tnum">{g.contracted}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-semibold tnum">{g.delivered}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tnum">
                          {canViewRetainer ? formatINR(unitPrice, client.currency) : "Restricted"}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tnum">
                          {canViewRetainer ? formatINR(g.contracted * unitPrice, client.currency) : "Restricted"}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold tnum">
                          {canViewRetainer ? formatINR(g.delivered * unitPrice, client.currency) : "Restricted"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Monetizable Upsell & Cross-Sell Opportunities */}
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-ink" />
                <h3 className="text-sm font-bold text-ink">
                  Commercial Recovery &amp; Expansion Plans ({opportunities.length})
                </h3>
              </div>
              <Link href="/opportunities" className="btn-secondary py-1.5 text-xs">
                Open Opportunities Workbench →
              </Link>
            </div>
            <div className="space-y-3">
              {opportunities.map((o) => (
                <div
                  key={`${o.clientId}-${o.service}`}
                  className="rounded-xl border border-paper-border bg-paper-soft p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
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
                      {o.blocked && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-800">
                          <ShieldAlert size={10} /> Held
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-bold text-ink tnum">
                      +{o.retainerLiftPct}% vs retainer (EV +{o.expectedLiftPct}%)
                    </span>
                  </div>
                  <p className="mt-2 font-medium text-ink">{o.recommendedPlan}</p>
                  <p className="mt-1 text-ink-muted">{o.performanceTrigger}</p>
                  {o.competitorSignals.length > 0 && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-ink-faint">
                      <Globe size={11} />
                      <span>{o.competitorSignals[0]}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

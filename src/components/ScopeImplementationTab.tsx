"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import clsx from "clsx";
import { Download, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { GscDailyPoint } from "@/lib/googleGaGsc";
import { buildImpactTimeline, buildTaskLifecycleProjection, type ImpactPreset } from "@/lib/impactTimeline";
import type { ScopeImplementationImpact, ScopeRole } from "@/lib/scopeMaster";
import type { Client } from "@/lib/types";
import { HealthMetricTrend, StatTile } from "./ui";

const ScopeImpactChart = dynamic(() => import("./ScopeImpactChart"), {
  ssr: false,
  loading: () => <div className="mt-4 h-72 w-full animate-pulse rounded-xl bg-paper-soft" />,
});

const ScopeTaskLifecycleChart = dynamic(() => import("./ScopeTaskLifecycleChart"), {
  ssr: false,
  loading: () => <div className="mt-4 h-64 w-full animate-pulse rounded-xl bg-paper-soft" />,
});

const PRESETS: { key: ImpactPreset; label: string }[] = [
  { key: "14d_compare", label: "14d vs Prev 14d" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "3m", label: "Last 3 Months" },
  { key: "6m", label: "6 Months" },
  { key: "1y", label: "1 Year (incl. Pre-Onboarding)" },
  { key: "all", label: "All Past" },
  { key: "custom", label: "Custom Dates" },
];

export function ScopeImplementationTab({
  client,
  implementations,
  role,
  canExecute,
  canEditPlan,
  todayISO,
  onMutate,
  onNotify,
}: {
  client?: Client;
  implementations: ScopeImplementationImpact[];
  role: ScopeRole;
  canExecute: boolean;
  canEditPlan: boolean;
  todayISO: string;
  onMutate: (
    action: string,
    payload: Record<string, unknown>,
    successMsg?: string
  ) => Promise<unknown>;
  onNotify: (msg: string) => void;
}) {
  const clientId = client?.id ?? "";
  const [preset, setPreset] = useState<ImpactPreset>("1y");
  const [customStart, setCustomStart] = useState("2025-12-01");
  const [customEnd, setCustomEnd] = useState(todayISO);
  const [selectedImpId, setSelectedImpId] = useState<string>("");
  const [showImpressions, setShowImpressions] = useState(true);
  const [liveGscPoints, setLiveGscPoints] = useState<GscDailyPoint[]>([]);
  const [liveNote, setLiveNote] = useState("");
  const [fetchingGsc, setFetchingGsc] = useState(false);

  const [newImp, setNewImp] = useState({
    taskName: "",
    discoveredBy: "SEO Team" as "SEO Team" | "Client",
    category: "Technical" as ScopeImplementationImpact["category"],
    discoveredDate: todayISO,
    seoDeliveredDate: todayISO,
    clientImplementedDate: "",
    gscClicksPre: "",
    gscClicksPost: "",
    gscImprPre: "",
    gscImprPost: "",
    gaSessionsPre: "",
    gaSessionsPost: "",
    daPre: "",
    daPost: "",
    drPre: "",
    drPost: "",
    projectedUpliftPct: "",
    notes: "",
  });

  useEffect(() => {
    setLiveGscPoints([]);
    setLiveNote("");
    setSelectedImpId("");
  }, [clientId]);

  async function fetchLiveGsc() {
    if (!clientId) return;
    setFetchingGsc(true);
    setLiveNote("");
    try {
      const start =
        preset === "custom"
          ? customStart
          : new Date(Date.now() - 450 * 86_400_000).toISOString().slice(0, 10);
      const end = preset === "custom" ? customEnd : todayISO;
      const res = await fetch("/api/scope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_impact_timeline",
          role,
          payload: { clientId, startDate: start, endDate: end },
        }),
      });
      const json = (await res.json()) as {
        liveGscPoints?: GscDailyPoint[];
        liveConnected?: boolean;
        note?: string;
      };
      setLiveGscPoints(json.liveGscPoints ?? []);
      if (json.liveConnected && (json.liveGscPoints?.length ?? 0) > 0) {
        onNotify(`Loaded ${json.liveGscPoints?.length} days of live GSC clicks & impressions`);
      } else if (json.note) {
        setLiveNote(json.note);
      }
    } finally {
      setFetchingGsc(false);
    }
  }

  const timeline = useMemo(
    () =>
      buildImpactTimeline({
        history: client?.history ?? [],
        implementations,
        liveGscPoints,
        preset,
        customStart,
        customEnd,
        selectedImpId: selectedImpId || undefined,
        onboardedAt: client?.createdAt,
        todayISO,
      }),
    [
      client?.history,
      client?.createdAt,
      implementations,
      liveGscPoints,
      preset,
      customStart,
      customEnd,
      selectedImpId,
      todayISO,
    ]
  );

  const lifecycle = useMemo(
    () => buildTaskLifecycleProjection(implementations, client?.history ?? [], todayISO),
    [implementations, client?.history, todayISO]
  );

  async function exportImpactExcel() {
    const XLSX = await import("xlsx");
    const cName = client?.name ?? clientId;
    const c = timeline.comparison14d;

    const wb = XLSX.utils.book_new();

    // Sheet 1: Window & 14d Summary
    const summaryRows = [
      { Metric: "Client", Value: cName },
      { Metric: "Selected Window Preset", Value: PRESETS.find((p) => p.key === preset)?.label ?? preset },
      { Metric: "Date Range", Value: `${timeline.rangeStart} to ${timeline.rangeEnd}` },
      { Metric: "Data Source", Value: timeline.sourceLabel },
      { Metric: "Focused Implementation", Value: c.taskName },
      { Metric: "Implemented Date", Value: c.implementedDate || "Pending" },
      { Metric: "Pre Window (14d)", Value: c.preRangeLabel },
      { Metric: "Post Window (14d)", Value: c.postRangeLabel },
      { Metric: "GSC Clicks (Pre)", Value: c.preClicks },
      { Metric: "GSC Clicks (Post)", Value: c.postClicks },
      { Metric: "GSC Clicks Delta %", Value: c.clicksDeltaPct !== null ? `${c.clicksDeltaPct}%` : "N/A" },
      { Metric: "GSC Impressions (Pre)", Value: c.preImpressions },
      { Metric: "GSC Impressions (Post)", Value: c.postImpressions },
      {
        Metric: "GSC Impressions Delta %",
        Value: c.impressionsDeltaPct !== null ? `${c.impressionsDeltaPct}%` : "N/A",
      },
      { Metric: "GA4 Sessions (Pre)", Value: c.preSessions ?? "N/A" },
      { Metric: "GA4 Sessions (Post)", Value: c.postSessions ?? "N/A" },
      { Metric: "DA (Pre → Post)", Value: `${c.daPre ?? "—"} → ${c.daPost ?? "—"}` },
      { Metric: "DR (Pre → Post)", Value: `${c.drPre ?? "—"} → ${c.drPost ?? "—"}` },
      ...timeline.bullets.map((b, i) => ({ Metric: `Insight ${i + 1}`, Value: b })),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), "Window Summary");

    // Sheet 2: Timeline Series
    const seriesRows = timeline.points.map((pt) => ({
      Date: pt.date,
      Phase: pt.phase,
      GSC_Clicks: pt.clicks,
      GSC_Impressions: pt.impressions,
      CTR_Pct: pt.ctr,
      Avg_Position: pt.position ?? "",
      Implementations_Live: pt.events.join("; "),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(seriesRows.length ? seriesRows : [{ Note: "No timeline points" }]),
      "Timeline Series"
    );

    // Sheet 3: All Implementation Tasks, Open Duration & Projection Uplift
    const taskRows = lifecycle.items.map((item) => {
      const imp = item.rawImp;
      return {
        Task: imp.taskName,
        Category: imp.category,
        Discovered_By: imp.discoveredBy,
        Discovered_Date: imp.discoveredDate,
        SEO_Delivered_Date: imp.seoDeliveredDate ?? "Pending",
        Client_Implemented: item.clientImplemented ? "Yes" : "No (Pending)",
        Client_Implemented_Date: imp.clientImplementedDate ?? "Pending",
        Days_Open_Or_Turnaround: item.daysOpen,
        Projected_Improvement_Pct: `${item.projectedUpliftPct}%`,
        Projected_Monthly_Clicks_Gain: item.projectedMonthlyClicksGain,
        GSC_Clicks_Pre_14d: imp.gscClicksPre ?? "",
        GSC_Clicks_Post_14d: imp.gscClicksPost ?? "",
        GSC_Impressions_Pre_14d: imp.gscImprPre ?? "",
        GSC_Impressions_Post_14d: imp.gscImprPost ?? "",
        GA_Sessions_Pre_14d: imp.gaSessionsPre ?? "",
        GA_Sessions_Post_14d: imp.gaSessionsPost ?? "",
        DA_Pre: imp.daPre ?? "",
        DA_Post: imp.daPost ?? "",
        DR_Pre: imp.drPre ?? "",
        DR_Post: imp.drPost ?? "",
        Notes: imp.notes ?? "",
      };
    });
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(taskRows.length ? taskRows : [{ Note: "No tasks logged" }]),
      "Implementation Tasks"
    );

    XLSX.writeFile(wb, `impact-report-${clientId}-${preset}.xlsx`);
    onNotify("Exported detailed Impact Excel (.xlsx)");
  }

  const cmp = timeline.comparison14d;

  return (
    <div className="animate-fade-in space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatTile
          label="Total Tasks Tracked"
          value={implementations.length}
          sub={`${client?.name ?? clientId}`}
          emphasis
        />
        <StatTile
          label="Implemented by Client"
          value={implementations.filter((i) => Boolean(i.clientImplementedDate)).length}
          sub="Live on production"
        />
        <StatTile
          label="Pending Implementation"
          value={lifecycle.pendingCount}
          sub={`Avg ${lifecycle.avgOpenDaysPending}d open (max ${lifecycle.maxOpenDaysPending}d)`}
        />
        <StatTile
          label="Unlockable Projection Gain"
          value={`+${lifecycle.totalUnlockableMonthlyClicks.toLocaleString()}/mo`}
          sub={`+${lifecycle.totalUnlockableUpliftPct}% uplift if pending tasks go live`}
        />
      </div>

      {/* Graphical Task Lifecycle & Projection Improvement Presentation */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">Task Delivery, Open Aging &amp; Projection Impact Graph</div>
            <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
              Visual Implementation Status &amp; Forecast Improvement Potential ({implementations.length} Tasks)
            </h3>
            <p className="mt-0.5 text-xs text-ink-faint">
              Shows each task&apos;s SEO delivery date, how long it has been open, whether the client implemented it, and expected monthly projection improvement if implemented.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 text-ink-muted">
              Baseline: <strong className="text-ink">{lifecycle.monthlyBaselineClicks.toLocaleString()}/mo</strong>
            </span>
            <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800">
              Projected if Pending Live: <strong>{lifecycle.projectedMonthlyWithPending.toLocaleString()}/mo (+{lifecycle.totalUnlockableUpliftPct}%)</strong>
            </span>
          </div>
        </div>

        {lifecycle.items.length === 0 ? (
          <div className="py-8 text-center text-xs text-ink-faint">
            No implementation tasks logged for {client?.name ?? clientId} yet. Log a task below to visualize delivery aging and projection uplift.
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <ScopeTaskLifecycleChart items={lifecycle.items} />

            {/* Visual Per-Task Lifecycle Strip Cards */}
            <div className="grid gap-3 md:grid-cols-2">
              {lifecycle.items.map((item) => (
                <div
                  key={item.id}
                  className={clsx(
                    "rounded-xl border p-3.5 transition-all",
                    item.clientImplemented
                      ? "border-emerald-200 bg-emerald-50/35"
                      : item.daysOpen >= 21
                        ? "border-red-200 bg-red-50/35"
                        : "border-amber-200 bg-amber-50/35"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-muted border border-paper-border">
                          {item.category}
                        </span>
                        <span
                          className={clsx(
                            "rounded-full px-2 py-0.5 font-mono text-[10px] font-bold",
                            item.clientImplemented
                              ? "bg-[#DCFCE7] text-[#15803D]"
                              : "bg-amber-100 text-amber-900"
                          )}
                        >
                          {item.clientImplemented ? "Client Implemented" : "Not Implemented"}
                        </span>
                      </div>
                      <div className="mt-1.5 text-sm font-bold text-ink">{item.taskName}</div>
                    </div>

                    {canExecute && !item.clientImplemented && (
                      <button
                        type="button"
                        onClick={() =>
                          onMutate(
                            "upsert_implementation",
                            {
                              ...item.rawImp,
                              clientImplementedDate: todayISO,
                            },
                            `Marked "${item.taskName}" as implemented today (${todayISO}).`
                          )
                        }
                        className="btn-ghost px-2.5 py-1 text-[11px]"
                      >
                        Mark Implemented
                      </button>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-paper-border bg-white p-2.5 font-mono text-[11px]">
                    <div>
                      <div className="text-[9px] uppercase text-ink-faint">Delivered On</div>
                      <div className="mt-0.5 font-semibold text-ink tnum">
                        {item.seoDeliveredDate ?? "Pending"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-ink-faint">Open Duration</div>
                      <div
                        className={clsx(
                          "mt-0.5 font-bold tnum",
                          item.clientImplemented
                            ? "text-[#15803D]"
                            : item.daysOpen >= 21
                              ? "text-[#DC2626]"
                              : "text-amber-800"
                        )}
                      >
                        {item.clientImplemented ? `${item.daysOpen}d (Live)` : `${item.daysOpen} days open`}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase text-ink-faint">
                        {item.clientImplemented ? "Impact / Proj." : "If Implemented"}
                      </div>
                      <div className="mt-0.5 font-bold text-[#1D4ED8] tnum">
                        +{item.projectedUpliftPct}% (+{item.projectedMonthlyClicksGain.toLocaleString()}/mo)
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Timeline Controls + Line Graph + Bullet Summary */}
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">Pre vs Post Implementation Impact Timeline</div>
            <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
              GSC Clicks &amp; Impressions Timeline (14d Pre/Post &amp; Up to 1-Year+ View)
            </h3>
            <p className="mt-0.5 font-mono text-[11px] text-ink-faint">
              Source: {timeline.sourceLabel} · Window: {timeline.rangeStart} → {timeline.rangeEnd}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchLiveGsc}
              disabled={fetchingGsc}
              className="btn-ghost px-3 py-1.5 text-xs"
            >
              <RefreshCw size={13} className={clsx(fetchingGsc && "animate-spin")} />
              {fetchingGsc ? "Loading GSC…" : "Sync Live GSC"}
            </button>
            <button
              type="button"
              onClick={exportImpactExcel}
              className="btn-primary px-3.5 py-1.5 text-xs"
            >
              <Download size={13} /> Export Impact Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Preset Toggles */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPreset(p.key)}
              className={clsx(
                "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-all",
                preset === p.key
                  ? "border-ink bg-ink text-white shadow-tactile-xs"
                  : "border-paper-border bg-white text-ink-muted hover:border-ink hover:text-ink"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {preset === "custom" && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="inp w-auto py-1 font-mono text-xs"
              />
              <span className="font-mono text-xs text-ink-faint">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="inp w-auto py-1 font-mono text-xs"
              />
            </div>
          )}
          {implementations.length > 0 && (
            <select
              value={selectedImpId}
              onChange={(e) => setSelectedImpId(e.target.value)}
              className="inp w-auto py-1.5 text-xs"
            >
              <option value="">Focus task: Latest implemented / portfolio</option>
              {implementations.map((imp) => (
                <option key={imp.id} value={imp.id}>
                  {imp.taskName} {imp.clientImplementedDate ? `(${imp.clientImplementedDate})` : "(Pending)"}
                </option>
              ))}
            </select>
          )}
          <label className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={showImpressions}
              onChange={(e) => setShowImpressions(e.target.checked)}
            />
            Show GSC Impressions
          </label>
        </div>

        {liveNote && (
          <div className="mt-3 rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2 text-xs text-ink-muted">
            {liveNote}
          </div>
        )}

        {/* 14d Pre vs Post Comparison Strip */}
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3">
            <div className="font-mono text-[10px] uppercase text-ink-faint">GSC Clicks (14d Pre → Post)</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="tnum font-mono text-sm font-bold text-ink">
                {cmp.preClicks.toLocaleString()} → {cmp.postClicks.toLocaleString()}
              </span>
              {cmp.clicksDeltaPct !== null && <HealthMetricTrend value={cmp.clicksDeltaPct} badge />}
            </div>
          </div>
          <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3">
            <div className="font-mono text-[10px] uppercase text-ink-faint">GSC Impressions (Pre → Post)</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="tnum font-mono text-sm font-bold text-ink">
                {cmp.preImpressions.toLocaleString()} → {cmp.postImpressions.toLocaleString()}
              </span>
              {cmp.impressionsDeltaPct !== null && (
                <HealthMetricTrend value={cmp.impressionsDeltaPct} badge />
              )}
            </div>
          </div>
          <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3">
            <div className="font-mono text-[10px] uppercase text-ink-faint">GA4 Sessions (14d)</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="tnum font-mono text-sm font-bold text-ink">
                {cmp.preSessions ?? "—"} → {cmp.postSessions ?? "—"}
              </span>
              {cmp.sessionsDeltaPct !== null && <HealthMetricTrend value={cmp.sessionsDeltaPct} badge />}
            </div>
          </div>
          <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3">
            <div className="font-mono text-[10px] uppercase text-ink-faint">Authority (DA / DR)</div>
            <div className="mt-1 font-mono text-sm font-bold text-ink tnum">
              DA {cmp.daPre ?? "—"}→{cmp.daPost ?? "—"} · DR {cmp.drPre ?? "—"}→{cmp.drPost ?? "—"}
            </div>
          </div>
        </div>

        {/* Line Graph */}
        {timeline.points.length === 0 ? (
          <div className="py-10 text-center text-xs text-ink-faint">
            No timeline points available for this window. Log implementation metrics or connect GSC.
          </div>
        ) : (
          <ScopeImpactChart
            points={timeline.points}
            markers={timeline.markers}
            showImpressions={showImpressions}
          />
        )}

        {/* Bullet Summary Below Graph */}
        <div className="mt-4 rounded-xl border border-paper-border bg-paper-soft p-4">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Impact Summary ({cmp.taskName})
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-ink">
            {timeline.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Log New Implementation & 2-Week Window Metrics */}
      {canExecute && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newImp.taskName.trim()) return;
            await onMutate(
              "upsert_implementation",
              { clientId, ...newImp },
              "Implementation task & 2-week window saved."
            );
            setNewImp({
              ...newImp,
              taskName: "",
              gscClicksPre: "",
              gscClicksPost: "",
              gscImprPre: "",
              gscImprPost: "",
              gaSessionsPre: "",
              gaSessionsPost: "",
              daPre: "",
              daPost: "",
              drPre: "",
              drPost: "",
              projectedUpliftPct: "",
              notes: "",
            });
          }}
          className="card p-5"
        >
          <div className="kicker">Log Implementation Lifecycle &amp; 2-Week Window</div>
          <h4 className="mt-0.5 text-sm font-bold">
            Add Task Discovery, SEO Delivery, Client Implementation &amp; GSC/GA/DA-DR Impact
          </h4>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              required
              value={newImp.taskName}
              onChange={(e) => setNewImp({ ...newImp, taskName: e.target.value })}
              placeholder="Task / Recommendation..."
              className="inp py-1.5 text-xs lg:col-span-2"
            />
            <select
              value={newImp.discoveredBy}
              onChange={(e) =>
                setNewImp({ ...newImp, discoveredBy: e.target.value as "SEO Team" | "Client" })
              }
              className="inp py-1.5 text-xs"
            >
              <option value="SEO Team">Discovered: SEO Team</option>
              <option value="Client">Discovered: Client</option>
            </select>
            <select
              value={newImp.category}
              onChange={(e) =>
                setNewImp({
                  ...newImp,
                  category: e.target.value as ScopeImplementationImpact["category"],
                })
              }
              className="inp py-1.5 text-xs"
            >
              <option value="Technical">Technical</option>
              <option value="On-Page">On-Page</option>
              <option value="Content">Content</option>
              <option value="GEO / AI">GEO / AI</option>
              <option value="Off-Page">Off-Page</option>
            </select>
            <input
              value={newImp.notes}
              onChange={(e) => setNewImp({ ...newImp, notes: e.target.value })}
              placeholder="Impact note..."
              className="inp py-1.5 text-xs"
            />
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block font-mono text-[10px] text-ink-faint">Discovered Date</label>
              <input
                type="date"
                value={newImp.discoveredDate}
                onChange={(e) => setNewImp({ ...newImp, discoveredDate: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-ink-faint">SEO Delivered Date</label>
              <input
                type="date"
                value={newImp.seoDeliveredDate}
                onChange={(e) => setNewImp({ ...newImp, seoDeliveredDate: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-ink-faint">Client Implemented Date</label>
              <input
                type="date"
                value={newImp.clientImplementedDate}
                onChange={(e) => setNewImp({ ...newImp, clientImplementedDate: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] text-ink-faint">
                Expected Proj. Uplift % (Optional)
              </label>
              <input
                type="number"
                step="0.5"
                placeholder="Auto by category"
                value={newImp.projectedUpliftPct}
                onChange={(e) => setNewImp({ ...newImp, projectedUpliftPct: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">Clicks Pre</label>
                <input
                  type="number"
                  placeholder="Pre"
                  value={newImp.gscClicksPre}
                  onChange={(e) => setNewImp({ ...newImp, gscClicksPre: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">Clicks 2w</label>
                <input
                  type="number"
                  placeholder="Post"
                  value={newImp.gscClicksPost}
                  onChange={(e) => setNewImp({ ...newImp, gscClicksPost: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">Impr Pre</label>
                <input
                  type="number"
                  placeholder="Pre"
                  value={newImp.gscImprPre}
                  onChange={(e) => setNewImp({ ...newImp, gscImprPre: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">Impr 2w</label>
                <input
                  type="number"
                  placeholder="Post"
                  value={newImp.gscImprPost}
                  onChange={(e) => setNewImp({ ...newImp, gscImprPost: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">GA Pre</label>
                <input
                  type="number"
                  placeholder="Pre"
                  value={newImp.gaSessionsPre}
                  onChange={(e) => setNewImp({ ...newImp, gaSessionsPre: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">GA 2w</label>
                <input
                  type="number"
                  placeholder="Post"
                  value={newImp.gaSessionsPost}
                  onChange={(e) => setNewImp({ ...newImp, gaSessionsPost: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">DR Pre</label>
                <input
                  type="number"
                  placeholder="DR"
                  value={newImp.drPre}
                  onChange={(e) => setNewImp({ ...newImp, drPre: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] text-ink-faint">DR 2w</label>
                <input
                  type="number"
                  placeholder="Post"
                  value={newImp.drPost}
                  onChange={(e) => setNewImp({ ...newImp, drPost: e.target.value })}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <button type="submit" className="btn-primary px-4 py-2 text-xs">
              <Plus size={13} /> Save Implementation &amp; Impact
            </button>
          </div>
        </form>
      )}

      {/* Implementation Impact Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4">
          <h3 className="text-base font-bold tracking-[-0.02em]">
            Implementation Timeline &amp; 2-Week Performance Impact Table ({implementations.length})
          </h3>
        </div>
        <div className="hairline" />
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-2.5">Task &amp; Discovery</th>
                <th className="py-2.5 pr-4">SEO Delivered</th>
                <th className="py-2.5 pr-4">Open Duration</th>
                <th className="py-2.5 pr-4">Client Implemented</th>
                <th className="py-2.5 pr-4">2-Week Window</th>
                <th className="py-2.5 pr-4 text-right tnum">Proj. Improvement</th>
                <th className="py-2.5 pr-4 text-right tnum">GSC Clicks (2w)</th>
                <th className="py-2.5 pr-4 text-right tnum">GA Sessions (2w)</th>
                <th className="py-2.5 pr-4 text-right tnum">DA / DR</th>
                {canEditPlan && <th className="px-4 py-2.5 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {lifecycle.items.map((lc) => {
                const imp = lc.rawImp;
                const gscDiffPct =
                  imp.gscClicksPre && imp.gscClicksPost !== null
                    ? Math.round(((imp.gscClicksPost - imp.gscClicksPre) / imp.gscClicksPre) * 1000) / 10
                    : null;
                const gaDiffPct =
                  imp.gaSessionsPre && imp.gaSessionsPost !== null
                    ? Math.round(((imp.gaSessionsPost - imp.gaSessionsPre) / imp.gaSessionsPre) * 1000) / 10
                    : null;
                const drDiff =
                  imp.drPre !== null && imp.drPost !== null ? imp.drPost - imp.drPre : null;
                const daysElapsed = imp.clientImplementedDate
                  ? Math.max(
                      0,
                      Math.round(
                        (new Date(todayISO).getTime() - new Date(imp.clientImplementedDate).getTime()) /
                          86400000
                      )
                    )
                  : null;
                const windowStatus = !imp.clientImplementedDate
                  ? "Awaiting Implementation"
                  : daysElapsed !== null && daysElapsed >= 14
                    ? "2-Week Measured (14d)"
                    : `Measuring (Day ${daysElapsed ?? 0}/14)`;

                return (
                  <tr key={imp.id} className="hover:bg-paper-soft">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-ink">{imp.taskName}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-ink-faint">
                        Discovered by <strong className="text-ink">{imp.discoveredBy}</strong> · {imp.discoveredDate} · {imp.category}
                      </div>
                      {imp.notes && <div className="mt-0.5 text-[11px] text-ink-soft">{imp.notes}</div>}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] tnum">
                      {imp.seoDeliveredDate ?? "Pending"}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] tnum">
                      <span
                        className={clsx(
                          "font-semibold",
                          lc.clientImplemented
                            ? "text-[#15803D]"
                            : lc.daysOpen >= 21
                              ? "text-[#DC2626]"
                              : "text-amber-800"
                        )}
                      >
                        {lc.clientImplemented ? `${lc.daysOpen}d turnaround` : `${lc.daysOpen} days open`}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] tnum">
                      {imp.clientImplementedDate ? (
                        <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#16A34A]">
                          Yes · {imp.clientImplementedDate}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                          No · Pending client push
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[10px]">
                      <span className="rounded border border-paper-border bg-white px-2 py-0.5 font-semibold">
                        {windowStatus}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tnum">
                      <div className="font-bold text-[#1D4ED8]">
                        +{lc.projectedUpliftPct}%
                      </div>
                      <div className="text-[10px] text-ink-faint">
                        +{lc.projectedMonthlyClicksGain.toLocaleString()}/mo
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tnum">
                      <div>
                        {imp.gscClicksPre ?? "—"} → <strong>{imp.gscClicksPost ?? "—"}</strong>
                      </div>
                      {gscDiffPct !== null && <HealthMetricTrend value={gscDiffPct} badge />}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tnum">
                      <div>
                        {imp.gaSessionsPre ?? "—"} → <strong>{imp.gaSessionsPost ?? "—"}</strong>
                      </div>
                      {gaDiffPct !== null && <HealthMetricTrend value={gaDiffPct} badge />}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono tnum">
                      <div>
                        DA {imp.daPre ?? "—"}→{imp.daPost ?? "—"} · DR {imp.drPre ?? "—"}→{imp.drPost ?? "—"}
                      </div>
                      {drDiff !== null && <HealthMetricTrend value={drDiff} unit=" DR" badge />}
                    </td>
                    {canEditPlan && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            onMutate("delete_implementation", { id: imp.id }, "Implementation record removed.")
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-faint hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
              {lifecycle.items.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-5 py-8 text-center text-xs text-ink-faint">
                    No implementation timeline items logged for this client yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ResponsiveContainer,
  ComposedChart,
  Legend,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  Check,
  X,
  Save,
  ShieldCheck,
  Sparkles,
  Layers,
  Activity,
  GitBranch,
  Plus,
  Download,
  Target,
} from "lucide-react";
import type { Client } from "@/lib/types";
import type { WowMomReport } from "@/lib/wowMom";
import type {
  ClientAuthoritySnapshot,
  CompetitorBenchmark,
  ForecastKpiTargets,
  ForecastRevisionRecord,
  MarketEventRecord,
  Radar37Snapshot,
} from "@/lib/opsTypes";
import type { ImplementationItem } from "@/lib/blueprintHealth";
import type {
  ActivityMasterItem,
  ScopeImplementationImpact,
  ScopePlanItem,
  ScopeSummary,
} from "@/lib/scopeMaster";
import {
  AUTHORITY_PROJECTION_TABLE,
  SUPPLIED_CTR_CURVES,
  type CtrModelMode,
  type KeywordProjectionInput,
  type ProjectionPeriodUnit,
  type RankingBucket,
} from "@/lib/keywordForecast";
import {
  CONFIGURABLE_LLM_PLATFORM_RULES,
  buildAiOverviewsKeywordProjection,
  buildAiVisibilityProjection,
  buildDadrProjection,
  buildKeywordRankingOverview,
  buildLlmReferralProjection,
  buildNonBrandedClicksForecast,
  buildValidationAndSelfCorrection,
  getBrandRegexForClient,
  type BrandRegexConfig,
  type MonthlyScenarioPoint,
} from "@/lib/forecastSystem";
import { Bar, HealthMetricTrend, StatTile } from "./ui";
import { useSlidingIndicator } from "./Tactile";
import {
  buildKpiTargetComparisonRows,
  downloadSeoGeoPlanExcel,
} from "@/lib/planExcel";

function fmtMonth(m: string) {
  const parts = m.split("-");
  if (parts.length < 2) return m;
  const mo = Number(parts[1]);
  if (!mo || mo < 1 || mo > 12) return m;
  const names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[mo]} ${parts[0].slice(2)}`;
}

type ForecastSectionTab =
  | "non_branded"
  | "dadr"
  | "ai_visibility"
  | "ai_overviews"
  | "llm_referral"
  | "keyword_rankings"
  | "governance";

const SECTION_TABS: { key: ForecastSectionTab; label: string }[] = [
  { key: "non_branded", label: "01. Non-Branded Clicks" },
  { key: "dadr", label: "02. DADR Authority" },
  { key: "ai_visibility", label: "03. AI Visibility (Radar 37)" },
  { key: "ai_overviews", label: "04. AI Overviews" },
  { key: "llm_referral", label: "05. LLM Referrals" },
  { key: "keyword_rankings", label: "06. Keyword Rankings" },
  { key: "governance", label: "Validation & Self-Correction" },
];

function ScenarioTable({
  rows,
  unit = "",
}: {
  rows: MonthlyScenarioPoint[];
  unit?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-ink-faint">
        Awaiting source baseline metrics to generate 6-month Conservative / Expected / Optimistic projections.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            <th className="py-2 pr-3">Month (6M Horizon)</th>
            <th className="py-2 pr-3 text-right">Conservative</th>
            <th className="py-2 pr-3 text-right">Expected</th>
            <th className="py-2 text-right">Optimistic</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-paper-line">
          {rows.map((r) => (
            <tr key={r.month}>
              <td className="py-2 pr-3 font-medium text-ink">{fmtMonth(r.month)}</td>
              <td className="py-2 pr-3 text-right font-mono tnum text-ink-muted">
                {r.conservative.toLocaleString()}{unit}
              </td>
              <td className="py-2 pr-3 text-right font-mono font-bold tnum text-ink">
                {r.expected.toLocaleString()}{unit}
              </td>
              <td className="py-2 text-right font-mono tnum text-emerald-700">
                {r.optimistic.toLocaleString()}{unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ForecastView({
  clients,
  wowMomReports = [],
  radar37ByClient = {},
  authorityByClient = {},
  keywordsByClient = {},
  competitorsByClient = {},
  marketEvents = [],
  forecastRevisions = [],
  implementationByClient = {},
  scopeMap = {},
  brandRegexByClient = {},
  kpiTargetsByClient = {},
  scopeItems = [],
  scopeCatalogue = [],
  scopeImplementations = [],
}: {
  clients: Client[];
  wowMomReports?: WowMomReport[];
  radar37ByClient?: Record<string, Radar37Snapshot>;
  authorityByClient?: Record<string, ClientAuthoritySnapshot>;
  keywordsByClient?: Record<string, KeywordProjectionInput[]>;
  competitorsByClient?: Record<string, CompetitorBenchmark[]>;
  marketEvents?: MarketEventRecord[];
  forecastRevisions?: ForecastRevisionRecord[];
  implementationByClient?: Record<string, ImplementationItem[]>;
  scopeMap?: Record<string, ScopeSummary>;
  brandRegexByClient?: Record<string, BrandRegexConfig>;
  kpiTargetsByClient?: Record<string, ForecastKpiTargets>;
  scopeItems?: ScopePlanItem[];
  scopeCatalogue?: ActivityMasterItem[];
  scopeImplementations?: ScopeImplementationImpact[];
}) {
  const router = useRouter();
  const [section, setSection] = useState<ForecastSectionTab>("non_branded");
  const [id, setId] = useState(
    clients.find((c) => c.id === "costseg") ? "costseg" : clients[0].id
  );
  const client = clients.find((c) => c.id === id) ?? clients[0];

  const [ctrMode, setCtrMode] = useState<CtrModelMode>("all_serps");
  const [periodUnit, setPeriodUnit] = useState<ProjectionPeriodUnit>("Monthly");
  const [journeyMonths, setJourneyMonths] = useState<3 | 6>(6);
  const [planExportMsg, setPlanExportMsg] = useState<string | null>(null);
  const [editingTargets, setEditingTargets] = useState(false);
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetSaveMsg, setTargetSaveMsg] = useState<string | null>(null);
  const [aiExplainLoading, setAiExplainLoading] = useState(false);
  const [aiExplain, setAiExplain] = useState<{ text: string; mode: string; costUsd: number } | null>(null);

  async function explainForecast() {
    setAiExplainLoading(true);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "forecast_explain", clientId: id, channel: section }),
      });
      const j = await res.json();
      if (res.ok && j.text) {
        setAiExplain({ text: j.text, mode: j.mode || "Pulse Brain", costUsd: Number(j.costUsd || 0) });
      }
    } finally {
      setAiExplainLoading(false);
    }
  }
  const savedTargets = kpiTargetsByClient[id] ?? null;
  const [targetDraft, setTargetDraft] = useState({
    nonBrandedClicks6mTarget: savedTargets?.nonBrandedClicks6mTarget?.toString() ?? "",
    mozDa6mTarget: savedTargets?.mozDa6mTarget?.toString() ?? "",
    ahrefsDr6mTarget: savedTargets?.ahrefsDr6mTarget?.toString() ?? "",
    aiVisibilityScoreTarget: savedTargets?.aiVisibilityScoreTarget?.toString() ?? "",
    aiCitationsTarget: savedTargets?.aiCitationsTarget?.toString() ?? "",
    aioKeywordsTarget: savedTargets?.aioKeywordsTarget?.toString() ?? "",
    llmReferrals6mTarget: savedTargets?.llmReferrals6mTarget?.toString() ?? "",
    top20KeywordsTarget: savedTargets?.top20KeywordsTarget?.toString() ?? "",
  });

  useEffect(() => {
    const t = kpiTargetsByClient[client.id] ?? null;
    setTargetDraft({
      nonBrandedClicks6mTarget: t?.nonBrandedClicks6mTarget?.toString() ?? "",
      mozDa6mTarget: t?.mozDa6mTarget?.toString() ?? "",
      ahrefsDr6mTarget: t?.ahrefsDr6mTarget?.toString() ?? "",
      aiVisibilityScoreTarget: t?.aiVisibilityScoreTarget?.toString() ?? "",
      aiCitationsTarget: t?.aiCitationsTarget?.toString() ?? "",
      aioKeywordsTarget: t?.aioKeywordsTarget?.toString() ?? "",
      llmReferrals6mTarget: t?.llmReferrals6mTarget?.toString() ?? "",
      top20KeywordsTarget: t?.top20KeywordsTarget?.toString() ?? "",
    });
      setEditingTargets(false);
      setTargetSaveMsg(null);
      setPlanExportMsg(null);
      setAiExplain(null);
  }, [client.id, kpiTargetsByClient]);

  // Live SAP Brand Regex editor state per selected client
  const resolvedRegexCfg = getBrandRegexForClient(client, brandRegexByClient[id]);
  const [regexInput, setRegexInput] = useState(resolvedRegexCfg.pattern);
  const [savingRegex, setSavingRegex] = useState(false);
  const [regexMsg, setRegexMsg] = useState<string | null>(null);

  useEffect(() => {
    const cfg = getBrandRegexForClient(client, brandRegexByClient[client.id]);
    setRegexInput(cfg.pattern);
    setRegexMsg(null);
  }, [client, brandRegexByClient]);

  // Live revision logging form
  const [revCadence, setRevCadence] = useState<"Twice-Monthly Check" | "Monthly Consolidated">(
    "Twice-Monthly Check"
  );
  const [revProjected, setRevProjected] = useState("");
  const [revActual, setRevActual] = useState("");
  const [revReason, setRevReason] = useState("");
  const [revAction, setRevAction] = useState("");
  const [savingRev, setSavingRev] = useState(false);
  const [revMsg, setRevMsg] = useState<string | null>(null);

  const { containerRef, setItemRef, rect } = useSlidingIndicator<HTMLDivElement>(id);
  const chSlider = useSlidingIndicator<HTMLDivElement>(section);

  const clientReports = useMemo(
    () => wowMomReports.filter((r) => r.clientId === id),
    [wowMomReports, id]
  );

  const liveBrandConfig: BrandRegexConfig = useMemo(
    () => ({
      ...resolvedRegexCfg,
      pattern: regexInput,
    }),
    [resolvedRegexCfg, regexInput]
  );

  // ── Compute all 6 Independent Specialist Models + Self-Correction Engine ──
  const nonBranded = useMemo(
    () => buildNonBrandedClicksForecast(client, clientReports, liveBrandConfig),
    [client, clientReports, liveBrandConfig]
  );

  const baseMonth = nonBranded.baseForecast.nextMonth || "2027-01";
  const authority = authorityByClient[id] ?? null;
  const competitors = competitorsByClient[id] ?? [];
  const radar37 = radar37ByClient[id] ?? null;
  const keywords = keywordsByClient[id] ?? [];
  const scopeSummary = scopeMap[id] ?? null;
  const implementations = implementationByClient[id] ?? [];

  const dadr = useMemo(
    () => buildDadrProjection(baseMonth, authority, competitors),
    [baseMonth, authority, competitors]
  );
  const aiVisibility = useMemo(
    () => buildAiVisibilityProjection(baseMonth, radar37, scopeSummary),
    [baseMonth, radar37, scopeSummary]
  );
  const aiOverviews = useMemo(
    () => buildAiOverviewsKeywordProjection(baseMonth, keywords, clientReports),
    [baseMonth, keywords, clientReports]
  );
  const llmReferral = useMemo(
    () => buildLlmReferralProjection(baseMonth, clientReports),
    [baseMonth, clientReports]
  );
  const keywordModel = useMemo(
    () => buildKeywordRankingOverview(keywords, clientReports, ctrMode, periodUnit),
    [keywords, clientReports, ctrMode, periodUnit]
  );

  const systemIntel = useMemo(
    () =>
      buildValidationAndSelfCorrection({
        client,
        nonBranded,
        dadr,
        aiVisibility,
        aiOverviews,
        llmReferral,
        keywordModel,
        competitors,
        marketEvents,
        scopeSummary,
        implementations,
        revisions: forecastRevisions,
      }),
    [
      client,
      nonBranded,
      dadr,
      aiVisibility,
      aiOverviews,
      llmReferral,
      keywordModel,
      competitors,
      marketEvents,
      scopeSummary,
      implementations,
      forecastRevisions,
    ]
  );

  const allClientSummaries = useMemo(
    () =>
      clients.map((c) => {
        const reps = wowMomReports.filter((r) => r.clientId === c.id);
        const cfg = getBrandRegexForClient(c, brandRegexByClient[c.id]);
        const nb = buildNonBrandedClicksForecast(c, reps, cfg);
        return { c, nb };
      }),
    [clients, wowMomReports, brandRegexByClient]
  );

  const chartData = useMemo(() => {
    const f = nonBranded.baseForecast;
    const share = nonBranded.brandFilter.nonBrandedSharePct / 100;
    const checkMap = new Map(f.checks.map((c) => [c.month, c]));
    const recent = nonBranded.historicalSeries.slice(-18);

    const rows = recent.map((p) => {
      const chk = checkMap.get(p.month);
      const predNb = chk ? Math.round(chk.predicted * share) : null;
      const lowerNb = chk ? Math.round(chk.lower * share) : null;
      const upperNb = chk ? Math.round(chk.upper * share) : null;
      return {
        month: p.month,
        label: fmtMonth(p.month),
        actualNonBranded: p.nonBrandedClicks as number | null,
        projectedExpected: predNb,
        bandLower: lowerNb,
        bandSpan: lowerNb !== null && upperNb !== null ? upperNb - lowerNb : null,
      };
    });

    for (const s of nonBranded.sixMonthScenarios) {
      rows.push({
        month: s.month,
        label: fmtMonth(s.month),
        actualNonBranded: null,
        projectedExpected: s.expected,
        bandLower: s.conservative,
        bandSpan: s.optimistic - s.conservative,
      });
    }
    return rows;
  }, [nonBranded]);

  const last6Checks = nonBranded.baseForecast.checks.slice(-6);

  async function saveRegex(e: React.FormEvent) {
    e.preventDefault();
    setSavingRegex(true);
    setRegexMsg(null);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_brand_regex",
          clientId: id,
          pattern: regexInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save SAP regex");
      setRegexMsg("Saved SAP brand exclusion regex & incremented version.");
      router.refresh();
    } catch (err) {
      setRegexMsg(err instanceof Error ? err.message : "Could not save regex");
    } finally {
      setSavingRegex(false);
    }
  }

  async function saveRevision(e: React.FormEvent) {
    e.preventDefault();
    if (!revProjected || !revReason.trim()) return;
    setSavingRev(true);
    setRevMsg(null);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_forecast_revision",
          clientId: id,
          cadence: revCadence,
          previousProjectedTraffic: nonBranded.sixMonthScenarios[0]?.expected ?? 0,
          revisedProjectedTraffic: Number(revProjected),
          actualObservedTraffic: revActual ? Number(revActual) : null,
          confidenceLevel: nonBranded.confidenceLabel,
          revisionReason: revReason.trim(),
          correctiveAction: revAction.trim() || "Recalibrated model weights",
        }),
      });
      if (!res.ok) throw new Error("Failed to save forecast revision");
      setRevProjected("");
      setRevActual("");
      setRevReason("");
      setRevAction("");
      setRevMsg("Logged versioned forecast revision (prior forecasts preserved).");
      router.refresh();
    } catch (err) {
      setRevMsg(err instanceof Error ? err.message : "Could not save revision");
    } finally {
      setSavingRev(false);
    }
  }

  const clientScopeItems = useMemo(
    () => scopeItems.filter((item) => item.clientId === id),
    [scopeItems, id]
  );
  const clientScopeImplementations = useMemo(
    () => scopeImplementations.filter((item) => item.clientId === id),
    [scopeImplementations, id]
  );

  const liveKpiTargets: ForecastKpiTargets | null = useMemo(() => {
    const parseOpt = (v: string) => (v.trim() === "" ? null : Number(v));
    const hasDraft = Object.values(targetDraft).some((v) => v.trim() !== "");
    if (!hasDraft && !savedTargets) return null;
    return {
      nonBrandedClicks6mTarget: parseOpt(targetDraft.nonBrandedClicks6mTarget),
      mozDa6mTarget: parseOpt(targetDraft.mozDa6mTarget),
      ahrefsDr6mTarget: parseOpt(targetDraft.ahrefsDr6mTarget),
      aiVisibilityScoreTarget: parseOpt(targetDraft.aiVisibilityScoreTarget),
      aiCitationsTarget: parseOpt(targetDraft.aiCitationsTarget),
      aioKeywordsTarget: parseOpt(targetDraft.aioKeywordsTarget),
      llmReferrals6mTarget: parseOpt(targetDraft.llmReferrals6mTarget),
      top20KeywordsTarget: parseOpt(targetDraft.top20KeywordsTarget),
      updatedAt: savedTargets?.updatedAt ?? new Date().toISOString().slice(0, 10),
    };
  }, [targetDraft, savedTargets]);

  const kpiTargetRows = useMemo(
    () =>
      buildKpiTargetComparisonRows({
        nonBranded,
        dadr,
        aiVisibility,
        aiOverviews,
        llmReferral,
        keywordModel,
        kpiTargets: liveKpiTargets,
      }),
    [nonBranded, dadr, aiVisibility, aiOverviews, llmReferral, keywordModel, liveKpiTargets]
  );

  async function saveKpiTargets(e: React.FormEvent) {
    e.preventDefault();
    setSavingTargets(true);
    setTargetSaveMsg(null);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_kpi_targets",
          clientId: id,
          ...targetDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save KPI targets");
      setTargetSaveMsg("Saved KPI targets vs current baseline.");
      setEditingTargets(false);
      router.refresh();
    } catch (err) {
      setTargetSaveMsg(err instanceof Error ? err.message : "Could not save KPI targets");
    } finally {
      setSavingTargets(false);
    }
  }

  function handleDownloadPlanExcel() {
    const todayISO = new Date().toISOString().slice(0, 10);
    const filename = downloadSeoGeoPlanExcel({
      client,
      journeyMonths,
      todayISO,
      nonBranded,
      dadr,
      aiVisibility,
      aiOverviews,
      llmReferral,
      keywordModel,
      kpiTargets: liveKpiTargets,
      radar37,
      authority,
      competitors,
      wowMomReports: clientReports,
      scopeItems: clientScopeItems,
      scopeSummary,
      scopeCatalogue,
      implementations: clientScopeImplementations,
    });
    setPlanExportMsg(`Downloaded ${filename} (6 tabs)`);
  }

  const visScore = aiVisibility.metrics.find((m) => m.key === "visibilityScore");
  const top20Current =
    keywordModel.currentBucketCounts["1-3"] +
    keywordModel.currentBucketCounts["4-5"] +
    keywordModel.currentBucketCounts["6-10"] +
    keywordModel.currentBucketCounts["11-20"];
  const top20Projected =
    keywordModel.projectedBucketCounts["1-3"] +
    keywordModel.projectedBucketCounts["4-5"] +
    keywordModel.projectedBucketCounts["6-10"] +
    keywordModel.projectedBucketCounts["11-20"];
  const top10Current =
    keywordModel.currentBucketCounts["1-3"] +
    keywordModel.currentBucketCounts["4-5"] +
    keywordModel.currentBucketCounts["6-10"];

  return (
    <div className="animate-fade-in space-y-6">
      {/* Top Bar: Client Switcher + Cadence Info */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          ref={containerRef}
          className="relative inline-flex flex-wrap gap-1.5 rounded-2xl border border-paper-border bg-white p-1.5"
        >
          {rect.ready && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-ink shadow-tactile-xs"
              style={{
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
                transition:
                  "transform 400ms cubic-bezier(0.34, 1.56, 0.64, 1), width 300ms cubic-bezier(0.34, 1.56, 0.64, 1), height 300ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            />
          )}
          {clients.map((c) => (
            <button
              key={c.id}
              ref={setItemRef(c.id)}
              onClick={() => setId(c.id)}
              className={clsx(
                "relative z-10 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                c.id === id ? "text-white" : "text-ink-muted hover:text-ink"
              )}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
          <div className="inline-flex items-center rounded-xl border border-paper-border bg-white p-0.5">
            {([3, 6] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setJourneyMonths(m)}
                className={clsx(
                  "rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-colors",
                  journeyMonths === m ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
                )}
              >
                {m}M Journey
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={explainForecast}
            disabled={aiExplainLoading}
            className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-50"
          >
            <Sparkles size={13} /> {aiExplainLoading ? "Analyzing…" : "AI Forecast Narrative"}
          </button>
          <button
            type="button"
            onClick={handleDownloadPlanExcel}
            className="btn-primary px-3 py-1.5 text-xs"
          >
            <Download size={13} /> Download 6-Tab Plan (.xlsx)
          </button>
          <span className="rounded-lg border border-paper-border bg-white px-2.5 py-1">
            Horizon: <strong className="text-ink">6 months</strong>
          </span>
        </div>
      </div>

      {planExportMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 font-mono text-xs text-emerald-800">
          {planExportMsg} — Tabs: Current Journey ({journeyMonths}M) · Past Year Trends (SEP KPI) · Projections (AI, NB, DA-DR) · Keywords &amp; Projections · MoM Roadmap (SEO &amp; GEO) · Additional Opportunities
        </div>
      )}

      {aiExplain && (
        <div className="rounded-xl border border-paper-border bg-white p-4 text-xs leading-relaxed text-ink shadow-card">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] uppercase text-ink-faint">
            <span>{aiExplain.mode} · {client.name} · {section.replace(/_/g, " ")} Narrative</span>
            <span>${aiExplain.costUsd.toFixed(4)}</span>
          </div>
          <div className="whitespace-pre-wrap">{aiExplain.text}</div>
        </div>
      )}

      {/* 6 Independent KPI Overview Cards (Never merged into a single score) */}
      <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-6">
        {[
          {
            tab: "non_branded" as ForecastSectionTab,
            kicker: "01 · Core SEO",
            title: "Non-Branded Clicks",
            value:
              nonBranded.sixMonthScenarios[0]?.expected.toLocaleString() ?? "—",
            sub: `Now: ${nonBranded.currentNonBrandedClicks.toLocaleString()} · ${nonBranded.confidenceLabel} conf`,
          },
          {
            tab: "dadr" as ForecastSectionTab,
            kicker: "02 · Authority",
            title: "DADR Projection",
            value:
              dadr.sixMonthDrScenarios[0]?.expected !== undefined
                ? `DR ${dadr.sixMonthDrScenarios[0].expected}`
                : "DR —",
            sub:
              dadr.currentDr !== null
                ? `Now: DR ${dadr.currentDr} · 6M: +${dadr.expectedDrGrowth6m ?? 0}`
                : "Awaiting DADR source",
          },
          {
            tab: "ai_visibility" as ForecastSectionTab,
            kicker: "03 · Radar 37",
            title: "AI Visibility",
            value:
              visScore?.projections6m[0]?.expected !== undefined
                ? `${visScore.projections6m[0].expected} pts`
                : "Awaiting",
            sub: aiVisibility.hasBaseline
              ? `${aiVisibility.promptsTracking ?? 0} prompts tracked`
              : "Connect Radar 37 data",
          },
          {
            tab: "ai_overviews" as ForecastSectionTab,
            kicker: "04 · Google AI",
            title: "AIO Keywords",
            value: `${aiOverviews.sixMonthScenarios[0]?.expected ?? aiOverviews.currentAioKeywords}`,
            sub: `Now: ${aiOverviews.currentAioKeywords}/${aiOverviews.totalMonitoredKeywords} KWs (${aiOverviews.netChangeAioKeywords >= 0 ? "+" : ""}${aiOverviews.netChangeAioKeywords})`,
          },
          {
            tab: "llm_referral" as ForecastSectionTab,
            kicker: "05 · GA4 AI Traffic",
            title: "LLM Referrals",
            value: `${llmReferral.totalProjectedNext.toLocaleString()}`,
            sub: `Now: ${llmReferral.totalCurrent.toLocaleString()} · ${llmReferral.platforms.length} LLMs`,
          },
          {
            tab: "keyword_rankings" as ForecastSectionTab,
            kicker: "06 · Rankings (1–20)",
            title: "Top 20 KWs (6M)",
            value: `${top20Projected}`,
            sub: `Now: ${top20Current}/${keywordModel.totalTracked} Top 20 · Not Top 20: ${keywordModel.currentBucketCounts["Not in Top 20"]}`,
          },
        ].map((card) => (
          <button
            key={card.tab}
            type="button"
            onClick={() => setSection(card.tab)}
            className={clsx(
              "rounded-2xl border p-3.5 text-left transition-all",
              section === card.tab
                ? "border-ink bg-ink text-white shadow-tactile-xs"
                : "border-paper-border bg-white hover:border-ink"
            )}
          >
            <div
              className={clsx(
                "font-mono text-[9px] uppercase tracking-wider",
                section === card.tab ? "text-white/60" : "text-ink-faint"
              )}
            >
              {card.kicker}
            </div>
            <div className="mt-1 text-xs font-semibold">{card.title}</div>
            <div className="mt-1.5 font-mono text-lg font-bold tnum">{card.value}</div>
            <div
              className={clsx(
                "mt-0.5 text-[10px]",
                section === card.tab ? "text-white/75" : "text-ink-faint"
              )}
            >
              {card.sub}
            </div>
          </button>
        ))}
      </div>

      {/* Where We Are Now -> KPI Targets Command Matrix (All KPI Targets Centralized in Forecasting) */}
      <form onSubmit={saveKpiTargets} className="card card-pad space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="kicker">KPI Targets vs Current Baseline</div>
            <h3 className="mt-0.5 flex items-center gap-2 text-sm font-bold text-ink">
              <Target size={15} />
              Where We Are Now → 6-Month KPI Targets ({client.name})
            </h3>
            <p className="mt-0.5 text-[11px] text-ink-faint">
              All Non-Branded Clicks, Moz DA, Ahrefs DR, AI Visibility, AIO, LLM Referral, and Top-20 Keyword targets live here in relation to current live performance.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {targetSaveMsg && (
              <span className="font-mono text-[11px] font-semibold text-emerald-700">
                {targetSaveMsg}
              </span>
            )}
            {editingTargets ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditingTargets(false)}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTargets}
                  className="btn-primary px-3 py-1.5 text-xs"
                >
                  <Save size={12} /> {savingTargets ? "Saving…" : "Save KPI Targets"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditingTargets(true)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                Edit KPI Targets
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                <th className="py-2 pr-3">Defined KPI</th>
                <th className="py-2 pr-3 text-right">Where We Are Now</th>
                <th className="py-2 pr-3 text-right">3M Expected</th>
                <th className="py-2 pr-3 text-right">6M Model Expected</th>
                <th className="py-2 pr-3 text-right">Defined 6M Target</th>
                <th className="py-2 text-right">Lift / Gap vs Now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {kpiTargetRows.map((row) => {
                const draftFieldMap: Record<string, keyof typeof targetDraft> = {
                  non_branded: "nonBrandedClicks6mTarget",
                  moz_da: "mozDa6mTarget",
                  ahrefs_dr: "ahrefsDr6mTarget",
                  ai_visibility: "aiVisibilityScoreTarget",
                  ai_citations: "aiCitationsTarget",
                  aio_keywords: "aioKeywordsTarget",
                  llm_referrals: "llmReferrals6mTarget",
                  top20_keywords: "top20KeywordsTarget",
                };
                const draftKey = draftFieldMap[row.kpiKey];
                return (
                  <tr key={row.kpiKey} className="hover:bg-paper-soft/60">
                    <td className="py-2 pr-3">
                      <div className="font-semibold text-ink">{row.dimension}</div>
                      <div className="font-mono text-[10px] text-ink-faint">{row.source}</div>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono font-semibold tnum text-ink">
                      {row.currentNow}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tnum text-ink-muted">
                      {row.projected3m}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tnum text-ink-muted">
                      {row.projected6m}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono font-bold tnum text-ink">
                      {editingTargets && draftKey ? (
                        <input
                          type="number"
                          min={0}
                          aria-label={`${row.dimension} 6M Target`}
                          placeholder={row.projected6m.replace(/[^0-9]/g, "") || "Target"}
                          value={targetDraft[draftKey]}
                          onChange={(e) =>
                            setTargetDraft({ ...targetDraft, [draftKey]: e.target.value })
                          }
                          className="inp w-28 py-1 text-right font-mono text-xs"
                        />
                      ) : (
                        row.target6m
                      )}
                    </td>
                    <td className="py-2 text-right font-mono text-[11px] font-semibold tnum text-emerald-700">
                      {row.deltaVsNow}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </form>

      {/* Specialist Engine Sub-Tabs */}
      <div
        ref={chSlider.containerRef}
        className="relative inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-paper-border bg-white p-1.5"
      >
        {chSlider.rect.ready && (
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-ink shadow-tactile-xs"
            style={{
              width: `${chSlider.rect.width}px`,
              height: `${chSlider.rect.height}px`,
              transform: `translate3d(${chSlider.rect.left}px, ${chSlider.rect.top}px, 0)`,
              transition:
                "transform 400ms cubic-bezier(0.34, 1.56, 0.64, 1), width 300ms cubic-bezier(0.34, 1.56, 0.64, 1), height 300ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        )}
        {SECTION_TABS.map((t) => (
          <button
            key={t.key}
            ref={chSlider.setItemRef(t.key)}
            type="button"
            onClick={() => setSection(t.key)}
            className={clsx(
              "relative z-10 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
              section === t.key
                ? chSlider.rect.ready
                  ? "text-white"
                  : "bg-ink text-white"
                : "text-ink-muted hover:text-ink"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* 01 · NON-BRANDED ORGANIC CLICKS                                  */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "non_branded" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Current Non-Branded Clicks"
              value={nonBranded.currentNonBrandedClicks.toLocaleString()}
              sub={`${nonBranded.brandFilter.nonBrandedSharePct}% non-branded share`}
              emphasis
            />
            <StatTile
              label={`Next Month Expected (${fmtMonth(baseMonth)})`}
              value={
                nonBranded.sixMonthScenarios[0]?.expected.toLocaleString() ?? "—"
              }
              sub={`Range: ${nonBranded.sixMonthScenarios[0]?.conservative.toLocaleString() ?? "—"}–${nonBranded.sixMonthScenarios[0]?.optimistic.toLocaleString() ?? "—"}`}
            />
            <StatTile
              label="Diagnostic Branded Clicks"
              value={nonBranded.currentBrandedDiagnostic.toLocaleString()}
              sub="Excluded from forecast total per SAP regex"
            />
            <StatTile
              label="Confidence & WAPE"
              value={`${nonBranded.confidenceLabel} (${nonBranded.wapePct}%)`}
              sub={`MAE ${nonBranded.maeValue.toLocaleString()} · Bias ${nonBranded.biasPct >= 0 ? "+" : ""}${nonBranded.biasPct}%`}
            />
          </div>

          {/* 6-Month Non-Branded Trajectory Chart */}
          <div className="card card-pad">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="kicker">KPI 01 · GSC + SAP Brand Regex Exclusion</div>
                <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                  {client.name} — Non-Branded Organic Clicks (18M Actual + 6M Horizon Scenarios)
                </h3>
                <p className="mt-1 text-xs text-ink-faint">
                  General GA4 sessions/users excluded. Brand queries filtered centrally via SAP regex{" "}
                  <code className="font-mono text-ink">{nonBranded.brandFilter.config.version}</code>.
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                {nonBranded.baseForecast.reliable ? (
                  <span className="chip-green">
                    <CheckCircle2 size={12} /> Range reliable
                  </span>
                ) : (
                  <span className="chip-red">
                    <AlertTriangle size={12} /> Range unreliable
                  </span>
                )}
                {nonBranded.baseForecast.driftDetected && (
                  <span className="chip-amber">
                    Drift detected ·{" "}
                    {nonBranded.baseForecast.driftMonth &&
                      fmtMonth(nonBranded.baseForecast.driftMonth)}
                  </span>
                )}
              </div>
            </div>

            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  <CartesianGrid stroke="#efefef" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#737373" }}
                    tickLine={false}
                    axisLine={{ stroke: "#e5e5e5" }}
                    interval="preserveStartEnd"
                    minTickGap={18}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#737373" }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                  />
                  <Tooltip
                    contentStyle={{
                      fontSize: 12,
                      borderRadius: 12,
                      border: "1.5px solid #0a0a0a",
                      boxShadow: "3px 3px 0px #0a0a0a",
                      backgroundColor: "#ffffff",
                    }}
                  />
                  <Area
                    dataKey="bandLower"
                    stackId="band"
                    stroke="none"
                    fill="transparent"
                    isAnimationActive={false}
                    connectNulls={false}
                  />
                  <Area
                    dataKey="bandSpan"
                    stackId="band"
                    stroke="none"
                    fill="#0a0a0a"
                    fillOpacity={0.08}
                    isAnimationActive={false}
                    connectNulls={false}
                  />
                  {nonBranded.baseForecast.driftMonth && (
                    <ReferenceLine
                      x={fmtMonth(nonBranded.baseForecast.driftMonth)}
                      stroke="#0a0a0a"
                      strokeDasharray="4 3"
                      label={{ value: "drift", fontSize: 10, fill: "#0a0a0a", position: "top" }}
                    />
                  )}
                  <Line
                    dataKey="actualNonBranded"
                    name="Actual Non-Branded"
                    stroke="#0a0a0a"
                    strokeWidth={2.2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                  <Line
                    dataKey="projectedExpected"
                    name="Projected Expected"
                    stroke="#16A34A"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 6-Month Scenario Table + Interactive SAP Brand Regex Governance */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad space-y-3">
              <div className="kicker">6-Month Scenario Table</div>
              <h3 className="text-sm font-bold text-ink">
                Conservative / Expected / Optimistic (Non-Branded Clicks)
              </h3>
              <ScenarioTable rows={nonBranded.sixMonthScenarios} />
            </div>

            <div className="card card-pad space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="kicker">SAP Branded-Query Regex Governance</div>
                  <h3 className="mt-0.5 text-sm font-bold text-ink">
                    Regex {nonBranded.brandFilter.config.version} · Updated{" "}
                    {nonBranded.brandFilter.config.updatedAt}
                  </h3>
                </div>
                <span
                  className={clsx(
                    "badge",
                    nonBranded.brandFilter.regexValid ? "badge-green" : "badge-red"
                  )}
                >
                  {nonBranded.brandFilter.regexValid ? "Valid Regex" : "Regex Error"}
                </span>
              </div>

              <form onSubmit={saveRegex} className="flex flex-wrap gap-2">
                <input
                  aria-label="SAP branded query regex"
                  value={regexInput}
                  onChange={(e) => setRegexInput(e.target.value)}
                  className="inp flex-1 font-mono text-xs"
                  placeholder="\b(brand|brand name)\b"
                />
                <button
                  type="submit"
                  disabled={savingRegex}
                  className="btn-primary py-1.5 text-xs"
                >
                  <Save size={13} />
                  {savingRegex ? "Saving…" : "Save SAP Regex"}
                </button>
              </form>
              {regexMsg && <p className="font-mono text-xs text-emerald-700">{regexMsg}</p>}
              {!nonBranded.brandFilter.regexValid && (
                <p className="font-mono text-xs text-red-700">
                  {nonBranded.brandFilter.error}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-paper-border bg-paper-soft p-3 text-xs">
                <div>
                  <div className="text-ink-faint">Queries Excluded (Branded)</div>
                  <div className="tnum font-mono font-bold text-ink">
                    {nonBranded.brandFilter.queriesExcluded} queries ·{" "}
                    {nonBranded.brandFilter.excludedBrandedClicks.toLocaleString()} clicks
                  </div>
                </div>
                <div>
                  <div className="text-ink-faint">Queries Retained (Non-Branded)</div>
                  <div className="tnum font-mono font-bold text-ink">
                    {nonBranded.brandFilter.queriesRetained} queries ·{" "}
                    {nonBranded.brandFilter.retainedNonBrandedClicks.toLocaleString()} clicks
                  </div>
                </div>
                {nonBranded.brandFilter.excludedSample.length > 0 && (
                  <div className="col-span-2 text-[11px] text-ink-faint">
                    Sample excluded: {nonBranded.brandFilter.excludedSample.join(", ")}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Last 6 Forecasts Checked + Cross-Portfolio WAPE Comparison */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad">
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Ensemble Weights &amp; Historical Backtest
              </h3>
              <p className="mt-0.5 text-xs text-ink-faint">
                {nonBranded.baseForecast.reliabilityReason}
              </p>
              <div className="mt-4 space-y-3">
                {nonBranded.baseForecast.weights.map((w) => (
                  <div key={w.key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold">{w.label}</span>
                      <span className="tnum text-ink-faint">
                        {Math.round(w.weight * 100)}% · MAE {w.mae.toLocaleString()}
                      </span>
                    </div>
                    <Bar value={w.weight * 100} />
                  </div>
                ))}
              </div>
              <table className="mt-5 w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-1.5">Month</th>
                    <th className="py-1.5 text-right">Actual</th>
                    <th className="py-1.5 text-right">Forecast</th>
                    <th className="py-1.5 text-right">Error</th>
                    <th className="py-1.5 text-right">In Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {last6Checks.map((c) => (
                    <tr key={c.month}>
                      <td className="py-1.5 font-medium">{fmtMonth(c.month)}</td>
                      <td className="py-1.5 text-right tnum">{c.actual.toLocaleString()}</td>
                      <td className="py-1.5 text-right tnum">{c.predicted.toLocaleString()}</td>
                      <td className="py-1.5 text-right tnum">{(c.absPctError * 100).toFixed(1)}%</td>
                      <td className="py-1.5 text-right">
                        {c.inRange ? (
                          <Check size={13} className="inline text-emerald-700" />
                        ) : (
                          <X size={13} className="inline text-red-600" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card card-pad">
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Portfolio Non-Branded Accuracy Comparison
              </h3>
              <p className="mt-0.5 text-xs text-ink-faint">
                Self-correcting WAPE vs baseline equal-weight error across all accounts.
              </p>
              <table className="mt-4 w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2 pr-3">Client</th>
                    <th className="py-2 pr-3 text-right">Non-Branded %</th>
                    <th className="py-2 pr-3 text-right">WAPE</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {allClientSummaries.map(({ c, nb }) => (
                    <tr
                      key={c.id}
                      onClick={() => setId(c.id)}
                      className={clsx(
                        "cursor-pointer transition-colors hover:bg-paper-soft",
                        c.id === id && "bg-paper-soft font-semibold"
                      )}
                    >
                      <td className="py-2 pr-3">{c.name}</td>
                      <td className="py-2 pr-3 text-right font-mono tnum">
                        {nb.brandFilter.nonBrandedSharePct}%
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tnum">{nb.wapePct}%</td>
                      <td className="py-2 text-right">
                        {nb.baseForecast.driftDetected ? (
                          <span className="chip-amber">Drift</span>
                        ) : nb.baseForecast.reliable ? (
                          <span className="chip-green">Reliable</span>
                        ) : (
                          <span className="chip-red">Watch</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* 02 · DADR AUTHORITY PROJECTIONS (INDEPENDENT DA & DR)              */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "dadr" && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-paper-border bg-paper-soft p-4 text-xs text-ink">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-ink" />
            <span>{dadr.guidanceNote}</span>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Moz DA (Independent)"
              value={
                dadr.currentDa !== null
                  ? `DA ${dadr.currentDa} → ${dadr.daAssessment.projectedNextScore}`
                  : "Awaiting DA"
              }
              sub={
                dadr.daAssessment.independentGain !== null
                  ? `${dadr.daAssessment.bucketName} · +${dadr.daAssessment.independentGain} DA (${dadr.daAssessment.timeframeLabel})`
                  : "Enter DA baseline"
              }
              emphasis
            />
            <StatTile
              label="Ahrefs DR (Independent)"
              value={
                dadr.currentDr !== null
                  ? `DR ${dadr.currentDr} → ${dadr.drAssessment.projectedNextScore}`
                  : "Awaiting DR"
              }
              sub={
                dadr.drAssessment.independentGain !== null
                  ? `${dadr.drAssessment.bucketName} · +${dadr.drAssessment.independentGain} DR (${dadr.drAssessment.timeframeLabel})`
                  : "Enter DR baseline"
              }
            />
            <StatTile
              label="Backlink Profile"
              value={dadr.referringDomains?.toLocaleString() ?? "—"}
              sub={`Referring domains · Spam Score ${dadr.spamScore !== null ? `${dadr.spamScore}%` : "—"}`}
            />
            <StatTile
              label="Competitor Avg DR"
              value={dadr.competitorAvgDr !== null ? `DR ${dadr.competitorAvgDr}` : "—"}
              sub={`${competitors.length} tracked competitors`}
            />
          </div>

          {/* Independent DA & DR Bucket Guidance + 6M Trajectories */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad space-y-3">
              <div className="kicker">Moz DA · Independent 6M Trajectory</div>
              <h3 className="text-sm font-bold text-ink">
                {dadr.daAssessment.bucketName} · {dadr.daAssessment.guidance}
              </h3>
              <ScenarioTable rows={dadr.sixMonthDaScenarios} />
            </div>

            <div className="card card-pad space-y-3">
              <div className="kicker">Ahrefs DR · Independent 6M Trajectory</div>
              <h3 className="text-sm font-bold text-ink">
                {dadr.drAssessment.bucketName} · {dadr.drAssessment.guidance}
              </h3>
              <ScenarioTable rows={dadr.sixMonthDrScenarios} />
            </div>
          </div>

          {/* 6-Bucket DA/DR Reference Benchmarks + 6 Projection Rules */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad space-y-3">
              <div className="kicker">DA / DR Growth Benchmarks</div>
              <h3 className="text-sm font-bold text-ink">
                Recommended Monthly Target Benchmarks (Quality Over Quantity)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase text-ink-faint">
                      <th className="py-2 pr-3">Current Score</th>
                      <th className="py-2 pr-3 text-right">Exp. DA</th>
                      <th className="py-2 pr-3 text-right">Exp. DR</th>
                      <th className="py-2 text-right">Timeline</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {AUTHORITY_PROJECTION_TABLE.map((t) => (
                      <tr key={t.bucketName}>
                        <td className="py-2 pr-3 font-semibold text-ink">
                          {t.minScore}–{t.maxScore}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-semibold text-ink">
                          +{t.daGain}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-semibold text-ink">
                          +{t.drGain}
                        </td>
                        <td className="py-2 text-right font-mono text-ink-muted">
                          {t.timeframeLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card card-pad space-y-3">
              <div className="kicker">6 Rules + Competitor Benchmarks</div>
              <h3 className="text-sm font-bold text-ink">
                Authority Governance &amp; Competitor Comparison
              </h3>
              <ul className="space-y-1.5 text-xs text-ink-muted">
                {dadr.rules.map((rule) => (
                  <li key={rule}>• {rule}</li>
                ))}
              </ul>
              {competitors.length > 0 && (
                <table className="mt-3 w-full border-t border-paper-line pt-2 text-xs">
                  <thead>
                    <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase text-ink-faint">
                      <th className="py-1.5 pr-3">Competitor</th>
                      <th className="py-1.5 pr-3 text-right">DR</th>
                      <th className="py-1.5 text-right">Ref Domains</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {competitors.map((comp) => (
                      <tr key={comp.id}>
                        <td className="py-1.5 pr-3 font-semibold text-ink">{comp.domain}</td>
                        <td className="py-1.5 pr-3 text-right font-mono tnum">{comp.dr ?? "—"}</td>
                        <td className="py-1.5 text-right font-mono tnum">
                          {comp.referringDomains?.toLocaleString() ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* 03 · AI VISIBILITY PROJECTIONS (RADAR 37 — 9 KPIs + 4 FORECASTS)  */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "ai_visibility" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-paper-border bg-paper-soft px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-ink" />
              <span>
                <strong>Data Quality Check:</strong> {aiVisibility.promptMethodologyFlag}
              </span>
            </div>
            <span className="badge badge-ink">{aiVisibility.sourceLabel}</span>
          </div>

          {/* All 9 Radar 37 KPIs */}
          <div className="card card-pad space-y-3">
            <div className="kicker">Radar 37 · Complete 9-KPI AI Visibility Snapshot</div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {aiVisibility.radarKpis9.map((k) => (
                <div
                  key={k.label}
                  className="rounded-xl border border-paper-border bg-paper-soft/70 p-3 text-xs"
                >
                  <div className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    {k.label}
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold tnum text-ink">
                    {k.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {aiVisibility.metrics.map((metric) => (
              <div key={metric.key} className="card card-pad space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="kicker">Independent GEO Forecast Model</div>
                    <h3 className="mt-0.5 text-base font-bold text-ink">{metric.label}</h3>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[10px] uppercase text-ink-faint">Current</div>
                    <div className="text-lg font-bold tnum text-ink">
                      {metric.current !== null ? `${metric.current.toLocaleString()} ${metric.unit}` : "—"}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-ink-muted">{metric.note}</p>
                <ScenarioTable rows={metric.projections6m} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* 04 · AI OVERVIEWS KEYWORD VISIBILITY (AHREFS + SAP)               */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "ai_overviews" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Total Monitored Keywords"
              value={aiOverviews.totalMonitoredKeywords}
              sub="Deduplicated Ahrefs + SAP"
              emphasis
            />
            <StatTile
              label="Appearing in AI Overviews"
              value={aiOverviews.currentAioKeywords}
              sub={
                aiOverviews.totalMonitoredKeywords > 0
                  ? `${Math.round((aiOverviews.currentAioKeywords / Math.max(1, aiOverviews.totalMonitoredKeywords)) * 100)}% of monitored set`
                  : "No keyword data"
              }
            />
            <StatTile
              label="Gained / Lost / Net Δ"
              value={`${aiOverviews.netChangeAioKeywords >= 0 ? "+" : ""}${aiOverviews.netChangeAioKeywords}`}
              sub={`+${aiOverviews.gainedAioKeywords} gained · -${aiOverviews.lostAioKeywords} lost`}
            />
            <StatTile
              label="6M Expected AIO Keywords"
              value={aiOverviews.sixMonthScenarios[5]?.expected ?? aiOverviews.currentAioKeywords}
              sub="Keyword presence count (not AIO clicks)"
            />
          </div>

          <div className="rounded-2xl border border-paper-border bg-paper-soft px-4 py-3 text-xs text-ink-muted">
            {aiOverviews.sourceHierarchyNote}
          </div>

          <div className="card card-pad space-y-3">
            <div className="kicker">6-Month AI Overview Keyword Presence Projections</div>
            <ScenarioTable rows={aiOverviews.sixMonthScenarios} unit=" KWs" />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* 05 · LLM REFERRAL TRAFFIC (PLATFORM-SPECIFIC — GA4)               */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "llm_referral" && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-ink">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <span>{llmReferral.metricConfirmationNote}</span>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Total Current LLM Traffic"
              value={llmReferral.totalCurrent.toLocaleString()}
              sub="GA4 AI referral report"
              emphasis
            />
            <StatTile
              label={`Next Mo Aggregate (${fmtMonth(baseMonth)})`}
              value={llmReferral.totalProjectedNext.toLocaleString()}
              sub="Sum of independent platform forecasts"
            />
            <StatTile
              label="Configured Platforms"
              value={`${llmReferral.platforms.length}`}
              sub="ChatGPT · Perplexity · Gemini · Claude +"
            />
            <StatTile
              label="GA4 General Exclusion"
              value="Active"
              sub="Total GA4 users/sessions excluded"
            />
          </div>

          <div className="card card-pad space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="kicker">Platform-Specific Projections</div>
                <h3 className="mt-0.5 text-base font-bold text-ink">
                  LLM Referral Forecast by AI Platform (6-Month Horizon)
                </h3>
              </div>
              <div className="text-[11px] font-mono text-ink-faint">
                Dynamic detection enabled for emerging AI referrers
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-paper-line font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2 pr-3">AI Platform</th>
                    <th className="py-2 pr-3">Normalized Domain Rule</th>
                    <th className="py-2 pr-3 text-right">Prev</th>
                    <th className="py-2 pr-3 text-right">Actual</th>
                    <th className="py-2 pr-3 text-right">M+1 Forecast</th>
                    <th className="py-2 pr-3 text-right">M+3 Expected</th>
                    <th className="py-2 text-right">M+6 Expected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {llmReferral.platforms.map((p) => (
                    <tr key={p.platform}>
                      <td className="py-2.5 pr-3 font-semibold text-ink">
                        {p.platform}
                        {p.detectedDynamically && (
                          <span className="ml-1.5 rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[9px] text-blue-800">
                            Auto-detected
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-ink-faint">
                        {p.sourceRule}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tnum text-ink-muted">
                        {p.previousTraffic.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold tnum text-ink">
                        {p.currentTraffic.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold tnum text-emerald-700">
                        {(p.projected6m[0]?.expected ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tnum">
                        {(p.projected6m[2]?.expected ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold tnum">
                        {(p.projected6m[5]?.expected ?? 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-paper-soft font-bold">
                    <td className="py-2.5 pr-3 text-ink" colSpan={2}>
                      Total LLM Referral Traffic (Aggregated)
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tnum">
                      {llmReferral.platforms.reduce((s, p) => s + p.previousTraffic, 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tnum">
                      {llmReferral.totalCurrent.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tnum text-emerald-700">
                      {llmReferral.totalProjectedNext.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tnum">
                      {llmReferral.platforms
                        .reduce((s, p) => s + (p.projected6m[2]?.expected ?? 0), 0)
                        .toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right font-mono tnum">
                      {llmReferral.platforms
                        .reduce((s, p) => s + (p.projected6m[5]?.expected ?? 0), 0)
                        .toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-paper-border bg-paper-soft p-3 text-[11px] font-mono text-ink-muted">
              Configurable platform rules:{" "}
              {CONFIGURABLE_LLM_PLATFORM_RULES.map((r) => `${r.platform} (${r.pattern})`).join(" · ")}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* 06 · KEYWORD RANKING PROJECTIONS + EXCEL FORMULA + CTR TRAFFIC     */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "keyword_rankings" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-paper-border bg-paper-soft p-4 text-xs text-ink">
            <div className="flex items-start gap-2.5 max-w-xl">
              <Layers size={15} className="mt-0.5 shrink-0 text-ink" />
              <span>{keywordModel.formulaStatusNote}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-paper-border bg-white p-1">
                {(["Monthly", "Quarterly"] as const).map((pu) => (
                  <button
                    key={pu}
                    type="button"
                    onClick={() => setPeriodUnit(pu)}
                    className={clsx(
                      "rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold",
                      periodUnit === pu ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
                    )}
                  >
                    {pu}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-paper-border bg-white p-1">
                {(["all_serps", "with_ai_overview"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCtrMode(m)}
                    className={clsx(
                      "rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold",
                      ctrMode === m ? "bg-ink text-white" : "text-ink-muted hover:text-ink"
                    )}
                  >
                    {m === "all_serps" ? "All SERPs CTR" : "With AIO CTR"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Tracked Keywords"
              value={keywordModel.totalTracked}
              sub={`${keywordModel.normalizedCount} normalized (${keywordModel.abnormalHighSvCount} >50k S/V · ${keywordModel.navigationalLoginCount} login/nav)`}
              emphasis
            />
            <StatTile
              label="Current Top 20 (1–20)"
              value={top20Current}
              sub={`Projected Top 20: ${top20Projected} (Top 10: ${top10Current} · Not in Top 20: ${keywordModel.projectedBucketCounts["Not in Top 20"]})`}
            />
            <StatTile
              label={`Est. Non-Branded Clicks (${periodUnit === "Quarterly" ? "Q4" : "M4"})`}
              value={keywordModel.projectedNonBrandedTrafficP4.toLocaleString()}
              sub={`P1: ${keywordModel.projectedNonBrandedTrafficP1.toLocaleString()} clicks · Validates GSC without double-count`}
            />
            <StatTile
              label="GSC Avg Pos (Diagnostic)"
              value={
                keywordModel.gscAvgPositionCurrent !== null
                  ? keywordModel.gscAvgPositionCurrent
                  : "—"
              }
              sub={
                keywordModel.gscAvgPositionPrevious !== null
                  ? `Prev: ${keywordModel.gscAvgPositionPrevious} (separate diagnostic series)`
                  : "Diagnostic reference only"
              }
            />
          </div>

          {/* Full Keyword-Level Rank + Adjacent Traffic Projections Table (Columns A, B, C + P1..P4 Rank & Traffic) */}
          <div className="card card-pad space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="kicker">Keyword Ranking &amp; CTR Traffic Matrix ({periodUnit})</div>
                <h3 className="mt-0.5 text-sm font-bold text-ink">
                  Col A Keyword · Col B S/V · Col C Rank · Excel 8-Tier Target · 4 {periodUnit} Rank &amp; Traffic Columns
                </h3>
              </div>
              <span className="font-mono text-[11px] text-ink-faint">
                Showing {Math.min(30, keywordModel.rows.length)} of {keywordModel.rows.length} keywords
              </span>
            </div>

            {keywordModel.rows.length === 0 ? (
              <p className="text-xs text-ink-faint">No keyword planner / SAP rows loaded for {client.name}.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-paper-line font-mono text-[10px] uppercase text-ink-faint">
                      <th className="py-2 pr-3">A · Keyword &amp; Intent</th>
                      <th className="py-2 pr-3 text-right">B · S/V</th>
                      <th className="py-2 pr-3 text-right">C · Rank</th>
                      <th className="py-2 pr-3">Target Formula</th>
                      {[1, 2, 3, 4].map((n) => (
                        <th key={n} className="py-2 pr-2 text-right">
                          {periodUnit === "Quarterly" ? `Q${n}` : `M${n}`} Rank / Clicks
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {keywordModel.rows.slice(0, 30).map((row, idx) => (
                      <tr key={`${row.keyword}-${idx}`} className={row.excludedFromBaseline ? "bg-paper-soft/50" : undefined}>
                        <td className="py-2 pr-3">
                          <div className="font-semibold text-ink">{row.keyword}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1">
                            <span className="rounded bg-paper-soft px-1.5 py-0.5 font-mono text-[9px] text-ink-muted">
                              {row.intent}
                            </span>
                            {row.normalizationFlag !== "Normal" && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-800">
                                {row.normalizationFlag}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tnum">
                          <div>{row.searchVolume?.toLocaleString() ?? "—"}</div>
                          {row.normalizedSearchVolume !== row.searchVolume && (
                            <div className="text-[10px] text-amber-700">
                              norm: {row.normalizedSearchVolume?.toLocaleString() ?? 0}
                            </div>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-semibold tnum">
                          {row.currentRank !== null ? (
                            `#${row.currentRank}`
                          ) : (
                            <span className="text-ink-faint">Not in Top 20</span>
                          )}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-ink">
                          {row.targetLabel}
                        </td>
                        {row.periods.map((p) => (
                          <td key={p.periodIndex} className="py-2 pr-2 text-right font-mono tnum">
                            <span className="font-semibold text-ink">
                              {p.projectedRank !== null ? `#${p.projectedRank}` : "Not in Top 20"}
                            </span>
                            <span className="ml-1.5 text-[11px] text-emerald-700">
                              {p.projectedTraffic !== null ? `${p.projectedTraffic.toLocaleString()}` : "—"}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad space-y-3">
              <div className="kicker">Ranking Bucket Distribution</div>
              <h3 className="text-sm font-bold text-ink">
                Current vs Projected Keyword Buckets
              </h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase text-ink-faint">
                    <th className="py-2 pr-3">Ranking Bucket</th>
                    <th className="py-2 pr-3 text-right">Current KWs</th>
                    <th className="py-2 text-right">Projected ({periodUnit === "Quarterly" ? "Q4" : "M4"} Target)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {(
                    ["1-3", "4-5", "6-10", "11-20", "Not in Top 20"] as RankingBucket[]
                  ).map((b) => (
                    <tr key={b}>
                      <td className="py-2 pr-3 font-mono font-semibold text-ink">{b}</td>
                      <td className="py-2 pr-3 text-right font-mono tnum">
                        {keywordModel.currentBucketCounts[b]}
                      </td>
                      <td className="py-2 text-right font-mono font-bold tnum text-emerald-700">
                        {keywordModel.projectedBucketCounts[b]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card card-pad space-y-3">
              <div className="kicker">Configurable CTR Reference (Pos 1–10)</div>
              <h3 className="text-sm font-bold text-ink">
                Supplied CTR Table ({ctrMode === "all_serps" ? "All SERPs" : "With AI Overview"})
              </h3>
              <div className="grid grid-cols-5 gap-2 text-xs">
                {SUPPLIED_CTR_CURVES[ctrMode].map((pct, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-paper-border bg-paper-soft p-2.5 text-center"
                  >
                    <div className="font-mono text-[10px] text-ink-faint">Pos #{i + 1}</div>
                    <div className="mt-0.5 font-mono font-bold tnum text-ink">{pct}%</div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-ink-faint">
                Rankings and projections are counted strictly for 1–20 and Not in Top 20. Pos 11–20 return null CTR unless customized.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* ENGINES 2, 4, 5 & 6 · VALIDATION, GOVERNANCE & SELF-CORRECTION    */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {section === "governance" && (
        <div className="space-y-6">
          {/* Explainability & Deterministic vs AI Discipline */}
          <div className="card card-pad space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={16} className="text-ink" />
                <h3 className="text-base font-bold text-ink">
                  Forecast Explainability &amp; Cost-Optimized Architecture
                </h3>
              </div>
              <span className="badge badge-ink">Deterministic math · AI on anomalies only</span>
            </div>
            <p className="text-sm font-medium text-ink">
              {systemIntel.explainability.whyForecast}
            </p>
            <div className="grid gap-3 md:grid-cols-2 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                <div className="font-mono text-[10px] font-semibold uppercase text-emerald-800">
                  Supporting factors
                </div>
                <ul className="mt-1.5 space-y-1 text-ink-muted">
                  {systemIntel.explainability.supportingFactors.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
                <div className="font-mono text-[10px] font-semibold uppercase text-amber-800">
                  Inaccuracy risks &amp; watch items
                </div>
                <ul className="mt-1.5 space-y-1 text-ink-muted">
                  {systemIntel.explainability.inaccuracyRisks.length > 0 ? (
                    systemIntel.explainability.inaccuracyRisks.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))
                  ) : (
                    <li>• No material model drift or data risk flagged right now.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>

          {/* 8-Area Validation & 6 Source Reliability Scores */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-ink" />
                <h3 className="text-sm font-bold text-ink">
                  Engine 4 · 8-Area Pre-Forecast Validation Workflow
                </h3>
              </div>
              <div className="space-y-2 text-xs">
                {systemIntel.validationChecks.map((v) => (
                  <div
                    key={v.area}
                    className="flex items-start justify-between gap-3 rounded-xl border border-paper-border bg-paper-soft p-3"
                  >
                    <div>
                      <div className="font-semibold text-ink">{v.area}</div>
                      <p className="mt-0.5 text-ink-muted">{v.finding}</p>
                    </div>
                    <span
                      className={clsx(
                        "badge shrink-0",
                        v.status === "Pass"
                          ? "badge-green"
                          : v.status === "Action Required"
                            ? "badge-red"
                            : "badge-amber"
                      )}
                    >
                      {v.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card card-pad space-y-3">
              <div className="flex items-center gap-2">
                <GitBranch size={16} className="text-ink" />
                <h3 className="text-sm font-bold text-ink">
                  Engine 2 · Data Source Reliability Scores
                </h3>
              </div>
              <div className="space-y-2.5 text-xs">
                {systemIntel.sourceReliability.map((src) => (
                  <div
                    key={src.kpi}
                    className="rounded-xl border border-paper-border bg-paper-soft p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-ink">{src.kpi}</span>
                        <span className="ml-1.5 text-ink-faint">({src.source})</span>
                      </div>
                      <span className="font-mono font-bold tnum text-ink">
                        {src.reliabilityPct}% · {src.status}
                      </span>
                    </div>
                    <div className="mt-1.5">
                      <Bar value={src.reliabilityPct} />
                    </div>
                    <div className="mt-1 text-[11px] text-ink-muted">{src.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Engine 6 Horizon Accuracy (1M / 2M / 3M / 6M) + Revisions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card card-pad space-y-3">
              <div className="kicker">Engine 6 · Self-Correcting Accuracy by Horizon</div>
              <h3 className="text-sm font-bold text-ink">
                Forecast Error (WAPE) &amp; Bias: 1M · 2M · 3M · 6M
              </h3>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase text-ink-faint">
                    <th className="py-2 pr-3">Horizon</th>
                    <th className="py-2 pr-3 text-right">Samples</th>
                    <th className="py-2 pr-3 text-right">WAPE</th>
                    <th className="py-2 pr-3 text-right">Bias</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {systemIntel.horizonAccuracy.map((h) => (
                    <tr key={h.horizon}>
                      <td className="py-2 pr-3 font-semibold text-ink">{h.horizon}</td>
                      <td className="py-2 pr-3 text-right font-mono tnum">{h.sampleSize}</td>
                      <td className="py-2 pr-3 text-right font-mono tnum">{h.wapePct ?? "—"}%</td>
                      <td className="py-2 pr-3 text-right font-mono tnum">
                        {h.biasPct !== null ? `${h.biasPct >= 0 ? "+" : ""}${h.biasPct}%` : "—"}
                      </td>
                      <td className="py-2 text-right">
                        <span
                          className={clsx(
                            "badge",
                            h.status === "Calibrated"
                              ? "badge-green"
                              : h.status === "Watch"
                                ? "badge-amber"
                                : "badge-red"
                          )}
                        >
                          {h.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Versioned Forecast Revision Log */}
            <div className="card card-pad space-y-3">
              <div className="kicker">Engine 5 · Forecast Revisions (Preserves Prior Models)</div>
              <h3 className="text-sm font-bold text-ink">
                Log Revision / Calibration ({systemIntel.revisions.length} recorded)
              </h3>
              <form onSubmit={saveRevision} className="grid gap-2 text-xs sm:grid-cols-2">
                <select
                  value={revCadence}
                  onChange={(e) =>
                    setRevCadence(
                      e.target.value as "Twice-Monthly Check" | "Monthly Consolidated"
                    )
                  }
                  className="inp py-1.5 text-xs"
                >
                  <option value="Twice-Monthly Check">Twice-Monthly Check</option>
                  <option value="Monthly Consolidated">Monthly Consolidated</option>
                </select>
                <input
                  required
                  type="number"
                  value={revProjected}
                  onChange={(e) => setRevProjected(e.target.value)}
                  placeholder="Revised forecast clicks"
                  className="inp py-1.5 text-xs tnum"
                />
                <input
                  type="number"
                  value={revActual}
                  onChange={(e) => setRevActual(e.target.value)}
                  placeholder="Actual observed (optional)"
                  className="inp py-1.5 text-xs tnum"
                />
                <input
                  required
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                  placeholder="Revision reason *"
                  className="inp py-1.5 text-xs"
                />
                <input
                  value={revAction}
                  onChange={(e) => setRevAction(e.target.value)}
                  placeholder="Corrective action (optional)"
                  className="inp py-1.5 text-xs sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={savingRev}
                  className="btn-primary py-1.5 text-xs sm:col-span-2 justify-center"
                >
                  <Plus size={13} />
                  {savingRev ? "Logging revision…" : "Publish Versioned Forecast Revision"}
                </button>
              </form>
              {revMsg && <p className="font-mono text-xs text-emerald-700">{revMsg}</p>}
              <ul className="max-h-40 space-y-2 overflow-y-auto text-xs">
                {systemIntel.revisions.map((r) => (
                  <li key={r.id} className="rounded-xl border border-paper-border bg-paper-soft p-2.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-bold text-ink">
                        {r.version} · {r.cadence}
                      </span>
                      <span className="text-ink-faint">{r.createdAt.slice(0, 10)}</span>
                    </div>
                    <div className="mt-1 text-ink">
                      {r.previousProjectedTraffic.toLocaleString()} →{" "}
                      <strong>{r.revisedProjectedTraffic.toLocaleString()}</strong> · {r.revisionReason}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Configurable Methodology / Pending Inputs Matrix (Section 10) */}
          <div className="card card-pad space-y-3">
            <div className="kicker">Section 10 · Modular Methodology Configuration</div>
            <h3 className="text-sm font-bold text-ink">
              Pending Agency Formulas &amp; Confirmation Matrix
            </h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase text-ink-faint">
                  <th className="py-2 pr-3">Input / Model</th>
                  <th className="py-2 pr-3">What is needed</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-line">
                {systemIntel.pendingInputs.map((row) => (
                  <tr key={row.input}>
                    <td className="py-2 pr-3 font-semibold text-ink">{row.input}</td>
                    <td className="py-2 pr-3 text-ink-muted">{row.needed}</td>
                    <td className="py-2 text-right font-mono text-[11px] text-ink-faint">
                      {row.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

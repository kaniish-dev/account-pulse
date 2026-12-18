/**
 * Multi-Tab SEO & GEO Plan Excel Workbook Builder (.xlsx)
 *
 * Generates a 6-tab workbook from deterministic Forecasting, Scope Master,
 * SEP KPI History, Implementation Lifecycle, and Competitor Opportunity models:
 *  1. Current Journey (3M / 6M)
 *  2. Past Year Trends (SEP KPI)
 *  3. Projections (AI, NB, DA-DR)
 *  4. Keywords & Projections
 *  5. MoM Roadmap (SEO & GEO)
 *  6. Additional Opportunities (Page Dimensions, 3rd-Party Platforms, Reviews, AI Listicles)
 */

import * as XLSX from "xlsx";
import { clientOpportunities } from "./engine/opportunities";
import type {
  AiOverviewsForecastModel,
  AiVisibilityForecastModel,
  DadrForecastModel,
  KeywordRankingModel,
  LlmReferralForecastModel,
  NonBrandedForecastModel,
} from "./forecastSystem";
import { buildTaskLifecycleProjection } from "./impactTimeline";
import {
  AUTHORITY_PROJECTION_TABLE,
  type KeywordProjectionInput,
  type RankingBucket,
} from "./keywordForecast";
import type {
  ClientAuthoritySnapshot,
  CompetitorBenchmark,
  ForecastKpiTargets,
  Radar37Snapshot,
} from "./opsTypes";
import {
  DEFAULT_ACTIVITY_MASTER,
  type ActivityMasterItem,
  type ScopeImplementationImpact,
  type ScopePlanItem,
  type ScopeServiceModule,
  type ScopeSummary,
} from "./scopeMaster";
import type { Band, Client } from "./types";
import type { WowMomReport } from "./wowMom";

export interface PlanExcelBuildInput {
  client: Client;
  journeyMonths: 3 | 6;
  todayISO: string;
  nonBranded: NonBrandedForecastModel;
  dadr: DadrForecastModel;
  aiVisibility: AiVisibilityForecastModel;
  aiOverviews: AiOverviewsForecastModel;
  llmReferral: LlmReferralForecastModel;
  keywordModel: KeywordRankingModel;
  kpiTargets?: ForecastKpiTargets | null;
  radar37?: Radar37Snapshot | null;
  authority?: ClientAuthoritySnapshot | null;
  competitors: CompetitorBenchmark[];
  wowMomReports: WowMomReport[];
  scopeItems: ScopePlanItem[];
  scopeSummary: ScopeSummary | null;
  scopeCatalogue?: ActivityMasterItem[];
  implementations: ScopeImplementationImpact[];
}

export interface KpiTargetComparisonRow {
  kpiKey: string;
  dimension: string;
  currentNow: string;
  projected3m: string;
  projected6m: string;
  target6m: string;
  deltaVsNow: string;
  source: string;
}

function fmtPctChange(curr: number | null, target: number | null): string {
  if (curr === null || target === null || curr <= 0) return target !== null ? `-> ${target}` : "—";
  const diff = target - curr;
  const pct = Math.round((diff / curr) * 1000) / 10;
  return `${diff >= 0 ? "+" : ""}${diff.toLocaleString()} (${pct >= 0 ? "+" : ""}${pct}%)`;
}

/**
 * Shared "Where We Are Now -> KPI Targets" comparison matrix used both in
 * the Forecasting UI and in Tab 3 of the downloadable Excel plan.
 */
export function buildKpiTargetComparisonRows(params: {
  nonBranded: NonBrandedForecastModel;
  dadr: DadrForecastModel;
  aiVisibility: AiVisibilityForecastModel;
  aiOverviews: AiOverviewsForecastModel;
  llmReferral: LlmReferralForecastModel;
  keywordModel: KeywordRankingModel;
  kpiTargets?: ForecastKpiTargets | null;
}): KpiTargetComparisonRow[] {
  const { nonBranded, dadr, aiVisibility, aiOverviews, llmReferral, keywordModel, kpiTargets } =
    params;

  const visMetric = aiVisibility.metrics.find((m) => m.key === "visibilityScore");
  const citMetric = aiVisibility.metrics.find((m) => m.key === "totalCitations");

  const nbNow = nonBranded.currentNonBrandedClicks;
  const nb3m = nonBranded.sixMonthScenarios[2]?.expected ?? nbNow;
  const nb6m = nonBranded.sixMonthScenarios[5]?.expected ?? nb3m;
  const nbTarget = kpiTargets?.nonBrandedClicks6mTarget ?? nb6m;

  const daNow = dadr.currentDa;
  const da3m = dadr.sixMonthDaScenarios[2]?.expected ?? daNow;
  const da6m = dadr.sixMonthDaScenarios[5]?.expected ?? da3m;
  const daTarget = kpiTargets?.mozDa6mTarget ?? da6m;

  const drNow = dadr.currentDr;
  const dr3m = dadr.sixMonthDrScenarios[2]?.expected ?? drNow;
  const dr6m = dadr.sixMonthDrScenarios[5]?.expected ?? dr3m;
  const drTarget = kpiTargets?.ahrefsDr6mTarget ?? dr6m;

  const visNow = visMetric?.current ?? null;
  const vis3m = visMetric?.projections6m[2]?.expected ?? null;
  const vis6m = visMetric?.projections6m[5]?.expected ?? null;
  const visTarget = kpiTargets?.aiVisibilityScoreTarget ?? vis6m;

  const citNow = citMetric?.current ?? null;
  const cit3m = citMetric?.projections6m[2]?.expected ?? null;
  const cit6m = citMetric?.projections6m[5]?.expected ?? null;
  const citTarget = kpiTargets?.aiCitationsTarget ?? cit6m;

  const aioNow = aiOverviews.currentAioKeywords;
  const aio3m = aiOverviews.sixMonthScenarios[2]?.expected ?? aioNow;
  const aio6m = aiOverviews.sixMonthScenarios[5]?.expected ?? aio3m;
  const aioTarget = kpiTargets?.aioKeywordsTarget ?? aio6m;

  const llmNow = llmReferral.totalCurrent;
  const llm3m = llmReferral.platforms.reduce((s, p) => s + (p.projected6m[2]?.expected ?? 0), 0);
  const llm6m = llmReferral.platforms.reduce((s, p) => s + (p.projected6m[5]?.expected ?? 0), 0);
  const llmTarget = kpiTargets?.llmReferrals6mTarget ?? llm6m;

  const top20Now =
    keywordModel.currentBucketCounts["1-3"] +
    keywordModel.currentBucketCounts["4-5"] +
    keywordModel.currentBucketCounts["6-10"] +
    keywordModel.currentBucketCounts["11-20"];
  const top20Proj6m =
    keywordModel.projectedBucketCounts["1-3"] +
    keywordModel.projectedBucketCounts["4-5"] +
    keywordModel.projectedBucketCounts["6-10"] +
    keywordModel.projectedBucketCounts["11-20"];
  const top20Target = kpiTargets?.top20KeywordsTarget ?? top20Proj6m;

  return [
    {
      kpiKey: "non_branded",
      dimension: "Non-Branded Organic Clicks (Monthly)",
      currentNow: nbNow.toLocaleString(),
      projected3m: nb3m.toLocaleString(),
      projected6m: nb6m.toLocaleString(),
      target6m: nbTarget.toLocaleString(),
      deltaVsNow: fmtPctChange(nbNow, nbTarget),
      source: `GSC + SAP Regex ${nonBranded.brandFilter.config.version}`,
    },
    {
      kpiKey: "moz_da",
      dimension: "Moz Domain Authority (DA)",
      currentNow: daNow !== null ? `${daNow}` : "—",
      projected3m: da3m !== null ? `${da3m}` : "—",
      projected6m: da6m !== null ? `${da6m}` : "—",
      target6m: daTarget !== null ? `${daTarget}` : "—",
      deltaVsNow:
        daNow !== null && daTarget !== null
          ? `${daTarget - daNow >= 0 ? "+" : ""}${daTarget - daNow} DA (${dadr.daAssessment.timeframeLabel})`
          : "Awaiting DA baseline",
      source: "Independent DA Benchmark",
    },
    {
      kpiKey: "ahrefs_dr",
      dimension: "Ahrefs Domain Rating (DR)",
      currentNow: drNow !== null ? `${drNow}` : "—",
      projected3m: dr3m !== null ? `${dr3m}` : "—",
      projected6m: dr6m !== null ? `${dr6m}` : "—",
      target6m: drTarget !== null ? `${drTarget}` : "—",
      deltaVsNow:
        drNow !== null && drTarget !== null
          ? `${drTarget - drNow >= 0 ? "+" : ""}${drTarget - drNow} DR (${dadr.drAssessment.timeframeLabel})`
          : "Awaiting DR baseline",
      source: "Independent DR Benchmark",
    },
    {
      kpiKey: "ai_visibility",
      dimension: "AI Visibility Score (Radar 37)",
      currentNow: visNow !== null ? `${visNow} pts` : "Awaiting",
      projected3m: vis3m !== null ? `${vis3m} pts` : "Awaiting",
      projected6m: vis6m !== null ? `${vis6m} pts` : "Awaiting",
      target6m: visTarget !== null ? `${visTarget} pts` : "Set in Forecast",
      deltaVsNow: fmtPctChange(visNow, visTarget),
      source: aiVisibility.sourceLabel,
    },
    {
      kpiKey: "ai_citations",
      dimension: "Website Citations Across AI Prompts",
      currentNow: citNow !== null ? citNow.toLocaleString() : "Awaiting",
      projected3m: cit3m !== null ? cit3m.toLocaleString() : "Awaiting",
      projected6m: cit6m !== null ? cit6m.toLocaleString() : "Awaiting",
      target6m: citTarget !== null ? citTarget.toLocaleString() : "Set in Forecast",
      deltaVsNow: fmtPctChange(citNow, citTarget),
      source: aiVisibility.sourceLabel,
    },
    {
      kpiKey: "aio_keywords",
      dimension: "Google AI Overviews Keywords",
      currentNow: `${aioNow} / ${aiOverviews.totalMonitoredKeywords}`,
      projected3m: `${aio3m}`,
      projected6m: `${aio6m}`,
      target6m: `${aioTarget}`,
      deltaVsNow: fmtPctChange(aioNow, aioTarget),
      source: "Ahrefs + SAP Sheet",
    },
    {
      kpiKey: "llm_referrals",
      dimension: "LLM Referral Traffic (AI Platforms)",
      currentNow: `${llmNow.toLocaleString()} (${llmReferral.platforms.length} LLMs)`,
      projected3m: llm3m.toLocaleString(),
      projected6m: llm6m.toLocaleString(),
      target6m: llmTarget.toLocaleString(),
      deltaVsNow: fmtPctChange(llmNow, llmTarget),
      source: "GA4 LLM Referral Exception",
    },
    {
      kpiKey: "top20_keywords",
      dimension: "Tracked Keywords in Top 20 (1–20 vs Not in Top 20)",
      currentNow: `${top20Now} / ${keywordModel.totalTracked}`,
      projected3m: `${Math.round((top20Now + top20Proj6m) / 2)} / ${keywordModel.totalTracked}`,
      projected6m: `${top20Proj6m} / ${keywordModel.totalTracked}`,
      target6m: `${top20Target} / ${keywordModel.totalTracked}`,
      deltaVsNow:
        top20Target !== null
          ? `${top20Target - top20Now >= 0 ? "+" : ""}${top20Target - top20Now} KWs in Top 20`
          : "—",
      source: `8-Tier Formula · ${keywordModel.periodUnit}`,
    },
  ];
}

function buildMonthPhaseFocus(item: ScopePlanItem | ActivityMasterItem, monthIndex: 1 | 2 | 3 | 4 | 5 | 6): string {
  const svc = item.service;
  const name = "activityName" in item ? item.activityName : item.name;
  const qty = "plannedQuantity" in item && item.plannedQuantity ? `${item.plannedQuantity} ${item.unit}` : item.unit;

  const focusMap: Record<ScopeServiceModule, Record<1 | 2 | 3 | 4 | 5 | 6, string>> = {
    SEO: {
      1: `Baseline audit & blueprint (${qty})`,
      2: `Core on-page / tech rollout (${qty})`,
      3: `Scale content & contextual links (${qty})`,
      4: `Mid-cycle CTR & silo tune-up (${qty})`,
      5: `Authority expansion & link velocity (${qty})`,
      6: `Q2 consolidation & winner refresh (${qty})`,
    },
    GEO: {
      1: `Prompt & entity gap baseline (${qty})`,
      2: `Schema & citeable block upgrades (${qty})`,
      3: `Listicle & brand-mention push (${qty})`,
      4: `Radar 37 Share-of-Voice optimization (${qty})`,
      5: `Expand non-branded AI prompt coverage (${qty})`,
      6: `Audit citation drift & refresh sources (${qty})`,
    },
    GMB: {
      1: `GBP audit, categories & NAP lock (${qty})`,
      2: `Local landing / service updates (${qty})`,
      3: `Weekly GMB posts, images & Q&A (${qty})`,
      4: `Hyper-local citations & local links (${qty})`,
      5: `Review velocity & local pack push (${qty})`,
      6: `Quarterly local KPI & map-pack review (${qty})`,
    },
    SCRUB: {
      1: `Map priority aggregators & directories (${qty})`,
      2: `Profile optimization & listing sync (${qty})`,
      3: `Scale authentic review postings (${qty})`,
      4: `Sentiment audit & negative remediation (${qty})`,
      5: `Expand niche / hotel / Amazon boards (${qty})`,
      6: `Rating parity benchmark vs competitors (${qty})`,
    },
    REDDIT: {
      1: `Subreddit mapping & compliance rules (${qty})`,
      2: `Warm-up threads & helpful comments (${qty})`,
      3: `Category conversation seeding (${qty})`,
      4: `Retention check & karma stability (${qty})`,
      5: `High-intent thread participation (${qty})`,
      6: `Community sentiment & referral audit (${qty})`,
    },
    ASO: {
      1: `App store metadata & keyword audit (${qty})`,
      2: `Title, subtitle & creative test (${qty})`,
      3: `Store conversion & install velocity (${qty})`,
      4: `Ratings & store review replies (${qty})`,
      5: `Seasonal keyword refresh (${qty})`,
      6: `Quarterly store visibility review (${qty})`,
    },
  };

  const map = focusMap[svc] ?? focusMap.SEO;
  if (/audit|migration|silo/i.test(name) && monthIndex > 3) {
    return monthIndex === 4 ? "Post-migration crawl QA" : monthIndex === 5 ? "Regression & index check" : "Quarterly technical health re-audit";
  }
  return map[monthIndex];
}

function buildCompetitorOpportunityRows(params: PlanExcelBuildInput) {
  const { client, competitors, scopeItems, authority, keywordModel, scopeSummary, radar37 } = params;
  const keywordInputs: KeywordProjectionInput[] = keywordModel.rows.map((r) => ({
    keyword: r.keyword,
    pageType: r.pageType,
    searchVolume: r.searchVolume,
    currentRank: r.currentRank ?? "Not in Top 20",
  }));
  const activeNames = new Set(scopeItems.map((i) => i.activityName.toLowerCase()));
  const activeServices = new Set(scopeItems.map((i) => i.service));
  const compList =
    competitors.length > 0
      ? competitors.map((c) => c.domain)
      : client.competitors ?? [];
  const compSummary =
    compList.length > 0
      ? compList.slice(0, 4).join(", ")
      : "Industry SERP & AI search competitors";
  const avgCompDr =
    competitors.filter((c) => c.dr !== null).length > 0
      ? Math.round(
          competitors.filter((c) => c.dr !== null).reduce((s, c) => s + (c.dr ?? 0), 0) /
            competitors.filter((c) => c.dr !== null).length
        )
      : null;

  const hasDimensionPages =
    scopeItems.some((i) => /pillar|landing|location|silo|comparison/i.test(i.activityName)) ||
    keywordModel.rows.filter((k) => k.pageType === "Pillar" || k.pageType === "Category").length >= 8;
  const hasScrubReviews =
    activeServices.has("SCRUB") ||
    scopeItems.some((i) => /review|directory|aggregator|scrub/i.test(i.activityName));
  const hasThirdParty =
    hasScrubReviews ||
    activeServices.has("GMB") ||
    scopeItems.some((i) => /guest post|citation|listing|profile/i.test(i.activityName));
  const hasAiListicles =
    scopeItems.some((i) => /listicle|brand mention|link insertion/i.test(i.activityName)) ||
    (radar37?.websiteCitations ?? 0) >= 20;

  const rows: Record<string, string | number>[] = [
    {
      Category: "Page Dimensions",
      Opportunity: "Commercial Pillar, Comparison ('vs / Alternative') & Location Dimension Pages",
      Gap_Status: hasDimensionPages ? "Expand Existing Coverage" : "Missing from Current Scope",
      Competitor_Activity:
        "Competitors operate dedicated comparison matrices, sub-service landing pages, interactive calculators, and regional/industry vertical templates capturing bottom-of-funnel & AIO queries.",
      Competitor_Benchmark: `${compSummary}${avgCompDr ? ` (Avg Comp DR: ${avgCompDr})` : ""}`,
      Client_Current_State: `${keywordModel.rows.filter((k) => k.pageType === "Pillar").length} tracked Pillar keywords · ${scopeItems.filter((i) => /landing|pillar/i.test(i.activityName)).length} landing/pillar task(s) in current scope`,
      Recommended_Action_Plan:
        "Launch structured Silo & Intent-Ecosystem landing page templates (commercial feature pages, competitor 'vs' comparisons, FAQPage + Product/Service Schema).",
      Est_Retainer_Lift_Pct: "+15% to +22% vs retainer",
      Primary_KPI_Impacted: "Non-Branded Clicks & Top 20 Keywords",
      Priority: "High",
    },
    {
      Category: "Third-Party Platform Optimization",
      Opportunity: "Business Directories, Niche Aggregators & SaaS/Service Marketplaces",
      Gap_Status: hasThirdParty ? "Partial / Needs Scale" : "Missing from Current Scope",
      Competitor_Activity:
        "Competitors maintain complete, keyword-optimized profiles across G2, Clutch, Trustpilot, Capterra, Amazon/hotel booking aggregators, Crunchbase, and local directories to dominate branded & category SERPs.",
      Competitor_Benchmark: `${compList[0] ?? "Top competitor"} multi-directory footprint`,
      Client_Current_State: `${activeServices.has("GMB") ? "GMB active" : "No GMB module"} · ${scopeItems.filter((i) => /directory|aggregator|listing/i.test(i.activityName)).length} directory/listing item(s) active`,
      Recommended_Action_Plan:
        "Claim, unify NAP, and optimize top 20–30 vertical aggregators, LinkedIn showcase, and B2B/B2C directories with structured service categories & trackable UTM CTAs.",
      Est_Retainer_Lift_Pct: "+10% to +15% vs retainer",
      Primary_KPI_Impacted: "SERP Real Estate, DR Diversity & Branded Trust",
      Priority: "High",
    },
    {
      Category: "Reviews Posting (SCRUB)",
      Opportunity: "Structured Multi-Platform Review Velocity & Sentiment Management",
      Gap_Status: hasScrubReviews ? "Active — Scale Velocity" : "Missing from Current Scope (SCRUB)",
      Competitor_Activity:
        "Competitors actively drive fresh verified reviews on Google Business Profile, Trustpilot, G2, Amazon, hotel/aggregator portals, and publish sentiment-aligned Q&A responses.",
      Competitor_Benchmark: `${compSummary} active review & rating signals`,
      Client_Current_State: activeServices.has("SCRUB")
        ? "SCRUB module active — verify weekly aggregator posting cadence"
        : "SCRUB department not contracted in current scope",
      Recommended_Action_Plan:
        "Activate SCRUB department workflow: monthly review acquisition & authentic response templates across GBP, industry aggregators, and review directories.",
      Est_Retainer_Lift_Pct: "+12% to +18% vs retainer",
      Primary_KPI_Impacted: "GBP Map Pack Conversions & AI Trust Sentiment",
      Priority: hasScrubReviews ? "Medium" : "High",
    },
    {
      Category: "AI Listicles & Citations",
      Opportunity: "'Best-of' Editorial Listicles & High-Authority Publications Cited by LLMs",
      Gap_Status: hasAiListicles ? "Scale Prompt Citations" : "Missing from Current Scope (GEO)",
      Competitor_Activity:
        "Competitors win placements inside 'Top 10 / Best [Category]' editorial listicles on Forbes/industry blogs/comparison publishers—the #1 source cited by ChatGPT, Perplexity & Google AI Overviews.",
      Competitor_Benchmark: `Radar 37 Share of Voice vs ${compSummary}`,
      Client_Current_State:
        radar37 && radar37.websiteCitations !== null
          ? `Radar 37: ${radar37.websiteCitations} website citations · ${radar37.promptsCiting ?? 0}/${radar37.promptsTracking ?? 0} prompts citing site`
          : "Radar 37 citation baseline awaiting sync / zero listicle outreach logged",
      Recommended_Action_Plan:
        "Audit top 50 high-intent prompts in Radar 37, identify editorial listicles citing competitors instead of client, and execute targeted listicle link-insertions & digital PR pitches.",
      Est_Retainer_Lift_Pct: "+15% to +25% vs retainer",
      Primary_KPI_Impacted: "Radar 37 Citations, Share of Voice % & LLM Referrals",
      Priority: "Critical",
    },
  ];

  // Append commercial expansion engine opportunities (always showing % vs retainer, never raw prices)
  const band: Band =
    scopeSummary?.deliveryHealthPct !== null && (scopeSummary?.deliveryHealthPct ?? 100) < 70
      ? "amber"
      : "green";
  const ops = clientOpportunities(client, band, {
    competitors,
    authority,
    keywords: keywordInputs,
    scopeSummary: scopeSummary ?? undefined,
  });
  for (const op of ops) {
    rows.push({
      Category: `Service Expansion (${op.opportunityKind})`,
      Opportunity: op.serviceLabel,
      Gap_Status: op.blocked ? `Hold: ${op.blockReason ?? "Delivery gate"}` : `${op.opportunityKind} Ready`,
      Competitor_Activity: op.competitorSignals.join(" · ") || "Competitor capability gap detected",
      Competitor_Benchmark: op.competitorSignals[0] ?? compSummary,
      Client_Current_State: op.currentState,
      Recommended_Action_Plan: `${op.recommendedPlan} (${op.performanceTrigger})`,
      Est_Retainer_Lift_Pct: `+${op.retainerLiftPct}% vs retainer`,
      Primary_KPI_Impacted: op.opportunityKind === "Cross-Sell" ? "Channel Expansion & AI/Local Share" : "Core Organic & Authority Growth",
      Priority: op.blocked ? "On Hold (Fix Delivery)" : op.retainerLiftPct >= 20 ? "High" : "Medium",
    });
  }

  // Flag notable catalogue activities not yet in active scope (e.g., Migration Checklist, Silo Review, Intent Ecosystem)
  const priorityCatalogueMissing = DEFAULT_ACTIVITY_MASTER.filter(
    (act) =>
      !activeNames.has(act.name.toLowerCase()) &&
      /silo|intent|citation|listicle|review|hyper-local|pillar/i.test(act.name + " " + act.description)
  ).slice(0, 6);

  for (const act of priorityCatalogueMissing) {
    rows.push({
      Category: `Scope Gap (${act.service})`,
      Opportunity: act.name,
      Gap_Status: "Not in Active Monthly Scope",
      Competitor_Activity: act.description,
      Competitor_Benchmark: compSummary,
      Client_Current_State: `0 ${act.unit} planned currently`,
      Recommended_Action_Plan: `Add ${act.name} (${act.cadence}) — Deliverable: ${act.evidenceRequirement}`,
      Est_Retainer_Lift_Pct: "+8% to +12% vs retainer",
      Primary_KPI_Impacted: `${act.service} Execution & Target Visibility`,
      Priority: "Medium",
    });
  }

  return rows;
}

/**
 * Builds the 6-tab XLSX Workbook object cleanly so both browser downloads
 * and Vitest unit tests can inspect exact sheet names and row payloads.
 */
export function buildSeoGeoPlanWorkbook(input: PlanExcelBuildInput): XLSX.WorkBook {
  const {
    client,
    journeyMonths,
    todayISO,
    nonBranded,
    dadr,
    aiVisibility,
    aiOverviews,
    llmReferral,
    keywordModel,
    kpiTargets,
    radar37,
    wowMomReports,
    scopeItems,
    scopeSummary,
    scopeCatalogue = DEFAULT_ACTIVITY_MASTER,
    implementations,
  } = input;

  const wb = XLSX.utils.book_new();
  const nbShare = nonBranded.brandFilter.nonBrandedSharePct / 100;

  // ── TAB 1: Current Journey (3M or 6M) ──────────────────────────────────────
  const journeySeries = nonBranded.historicalSeries.slice(-journeyMonths);
  const lifecycle = buildTaskLifecycleProjection(implementations, client.history, todayISO);
  const tab1Rows: Record<string, string | number>[] = [
    {
      Section: "CLIENT OVERVIEW",
      Field_Or_Month: "Client / Primary Domain",
      Value_Or_Clicks: `${client.name} (${client.domain ?? "—"})`,
      Non_Branded_Clicks: nonBranded.currentNonBrandedClicks,
      Branded_Diagnostic: nonBranded.currentBrandedDiagnostic,
      MoM_Delta_Pct: "—",
      Scope_Completed_Vs_Planned: scopeSummary
        ? `${scopeSummary.completedTotal}/${scopeSummary.plannedTotal ?? 0} (${scopeSummary.deliveryHealthPct ?? "—"}%)`
        : "—",
      Implementation_Status_Note: `${lifecycle.implementedCount} Implemented · ${lifecycle.pendingCount} Pending Client Push`,
    },
    ...journeySeries.map((pt, idx) => {
      const totalClicks = pt.nonBrandedClicks + pt.diagnosticBrandedClicks;
      const prevClicks = idx > 0 ? journeySeries[idx - 1].nonBrandedClicks : null;
      const momPct =
        prevClicks && prevClicks > 0
          ? `${Math.round(((pt.nonBrandedClicks - prevClicks) / prevClicks) * 1000) / 10}%`
          : "—";
      return {
        Section: `LAST ${journeyMonths}M JOURNEY`,
        Field_Or_Month: pt.month,
        Value_Or_Clicks: totalClicks,
        Non_Branded_Clicks: pt.nonBrandedClicks,
        Branded_Diagnostic: pt.diagnosticBrandedClicks,
        MoM_Delta_Pct: momPct,
        Scope_Completed_Vs_Planned:
          idx === journeySeries.length - 1 && scopeSummary
            ? `${scopeSummary.completedTotal}/${scopeSummary.plannedTotal ?? 0} units`
            : "Tracked",
        Implementation_Status_Note:
          implementations
            .filter((i) => (i.clientImplementedDate ?? "").slice(0, 7) === pt.month)
            .map((i) => `${i.taskName} (Live)`)
            .join("; ") || "—",
      };
    }),
    ...lifecycle.items.map((lc) => ({
      Section: "TASK LIFECYCLE & IMPACT",
      Field_Or_Month: lc.taskName,
      Value_Or_Clicks: lc.rawImp.gscClicksPost ?? lc.rawImp.gscClicksPre ?? "—",
      Non_Branded_Clicks: lc.projectedMonthlyClicksGain,
      Branded_Diagnostic: lc.daysOpen,
      MoM_Delta_Pct: `+${lc.projectedUpliftPct}% proj`,
      Scope_Completed_Vs_Planned: `Delivered: ${lc.seoDeliveredDate ?? "Pending"}`,
      Implementation_Status_Note: `${lc.clientImplemented ? `Implemented (${lc.clientImplementedDate})` : `Not Implemented (${lc.daysOpen}d open)`}`,
    })),
  ];
  const sheet1Name = `Current Journey (${journeyMonths}M)`;
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tab1Rows), sheet1Name);

  // ── TAB 2: Past Year Trends (SEP KPI) ──────────────────────────────────────
  const past12 = nonBranded.historicalSeries.slice(-12);
  const tab2Rows: Record<string, string | number>[] = [
    ...past12.map((pt, idx): Record<string, string | number> => {
      const totalClicks = pt.nonBrandedClicks + pt.diagnosticBrandedClicks;
      const estImpr = Math.round(totalClicks * 18);
      const prevPt = idx > 0 ? past12[idx - 1] : null;
      const prevTotal = prevPt ? prevPt.nonBrandedClicks + prevPt.diagnosticBrandedClicks : null;
      const momPct =
        prevTotal && prevTotal > 0
          ? `${Math.round(((totalClicks - prevTotal) / prevTotal) * 1000) / 10}%`
          : "—";
      return {
        Table_Group: "Past 12M Trend",
        Period_Or_Cadence: pt.month,
        KPI_Section: "Organic Search",
        KPI_Name: "Monthly Total / Non-Branded Clicks",
        Previous_Value: prevTotal ?? "—",
        Current_Value: totalClicks,
        Non_Branded_Share: pt.nonBrandedClicks,
        Branded_Diagnostic: pt.diagnosticBrandedClicks,
        Est_Impressions: estImpr,
        Delta_Pct: momPct,
      };
    }),
    ...wowMomReports.flatMap((rep) =>
      rep.kpis.map((k): Record<string, string | number> => {
        const prev = k.previousValue;
        const curr = k.currentValue;
        const delta = prev !== null && curr !== null ? curr - prev : null;
        const pct =
          delta !== null && prev !== null && prev > 0
            ? `${Math.round((delta / prev) * 1000) / 10}%`
            : "—";
        return {
          Table_Group: "SEP Master KPI Table",
          Period_Or_Cadence: `${rep.cadence}: ${rep.previousPeriodLabel} -> ${rep.currentPeriodLabel}`,
          KPI_Section: k.section,
          KPI_Name: k.metric,
          Previous_Value: prev ?? "—",
          Current_Value: curr ?? "—",
          Non_Branded_Share: curr !== null ? Math.round(curr * nbShare) : "—",
          Branded_Diagnostic: "—",
          Est_Impressions: "—",
          Delta_Pct: pct,
        };
      })
    ),
    ...aiVisibility.radarKpis9.map((r): Record<string, string | number> => ({
      Table_Group: "Radar 37 AI KPI Snapshot",
      Period_Or_Cadence: radar37?.capturedAt ?? todayISO,
      KPI_Section: "GEO / AI Visibility",
      KPI_Name: r.label,
      Previous_Value: "—",
      Current_Value: r.value,
      Non_Branded_Share: "—",
      Branded_Diagnostic: "—",
      Est_Impressions: "—",
      Delta_Pct: aiVisibility.sourceLabel,
    })),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tab2Rows), "Past Year Trends (SEP KPI)");

  // ── TAB 3: Projections (AI, Non-Branded Clicks & DA/DR) ────────────────────
  const kpiTargetRows = buildKpiTargetComparisonRows({
    nonBranded,
    dadr,
    aiVisibility,
    aiOverviews,
    llmReferral,
    keywordModel,
    kpiTargets,
  });

  const tab3Rows: Record<string, string | number>[] = [
    ...kpiTargetRows.map((t): Record<string, string | number> => ({
      Model_Block: "00. WHERE WE ARE NOW -> KPI TARGETS",
      Metric_Or_Month: t.dimension,
      Where_We_Are_Now: t.currentNow,
      Conservative_Or_3M: t.projected3m,
      Expected_Or_6M: t.projected6m,
      Defined_Target_6M: t.target6m,
      Delta_Or_Notes: `${t.deltaVsNow} · ${t.source}`,
    })),
    ...nonBranded.sixMonthScenarios.map((m): Record<string, string | number> => ({
      Model_Block: "01. NON-BRANDED CLICKS (6M)",
      Metric_Or_Month: m.month,
      Where_We_Are_Now: nonBranded.currentNonBrandedClicks,
      Conservative_Or_3M: m.conservative,
      Expected_Or_6M: m.expected,
      Defined_Target_6M: kpiTargets?.nonBrandedClicks6mTarget ?? nonBranded.sixMonthScenarios[5]?.expected ?? m.expected,
      Delta_Or_Notes: `Optimistic: ${m.optimistic.toLocaleString()} · Regex ${nonBranded.brandFilter.config.version}`,
    })),
    ...dadr.sixMonthDaScenarios.map((m, idx): Record<string, string | number> => ({
      Model_Block: "02A. MOZ DA (INDEPENDENT)",
      Metric_Or_Month: m.month,
      Where_We_Are_Now: dadr.currentDa ?? "—",
      Conservative_Or_3M: m.conservative,
      Expected_Or_6M: m.expected,
      Defined_Target_6M: kpiTargets?.mozDa6mTarget ?? dadr.sixMonthDaScenarios[5]?.expected ?? m.expected,
      Delta_Or_Notes:
        idx === 0
          ? `Bucket ${dadr.daAssessment.tierLabel} (+${dadr.daAssessment.independentGain} DA / ${dadr.daAssessment.timeframeLabel}) · Optimistic: ${m.optimistic}`
          : `Optimistic: ${m.optimistic}`,
    })),
    ...dadr.sixMonthDrScenarios.map((m, idx): Record<string, string | number> => ({
      Model_Block: "02B. AHREFS DR (INDEPENDENT)",
      Metric_Or_Month: m.month,
      Where_We_Are_Now: dadr.currentDr ?? "—",
      Conservative_Or_3M: m.conservative,
      Expected_Or_6M: m.expected,
      Defined_Target_6M: kpiTargets?.ahrefsDr6mTarget ?? dadr.sixMonthDrScenarios[5]?.expected ?? m.expected,
      Delta_Or_Notes:
        idx === 0
          ? `Bucket ${dadr.drAssessment.tierLabel} (+${dadr.drAssessment.independentGain} DR / ${dadr.drAssessment.timeframeLabel}) · Optimistic: ${m.optimistic}`
          : `Optimistic: ${m.optimistic}`,
    })),
    ...AUTHORITY_PROJECTION_TABLE.map((b): Record<string, string | number> => ({
      Model_Block: "02C. DA/DR 6-BUCKET BENCHMARKS",
      Metric_Or_Month: `${b.bucketName} (${b.minScore}-${b.maxScore})`,
      Where_We_Are_Now: `DA +${b.daGain} / DR +${b.drGain}`,
      Conservative_Or_3M: b.timeframeLabel,
      Expected_Or_6M: b.expectedGainLabel,
      Defined_Target_6M: "Independent DA & DR",
      Delta_Or_Notes: b.guidance,
    })),
    ...aiVisibility.metrics.flatMap((met): Record<string, string | number>[] =>
      met.projections6m.length > 0
        ? met.projections6m.map((p): Record<string, string | number> => ({
            Model_Block: `03. RADAR 37 (${met.label.toUpperCase()})`,
            Metric_Or_Month: p.month,
            Where_We_Are_Now: met.current ?? "—",
            Conservative_Or_3M: p.conservative,
            Expected_Or_6M: p.expected,
            Defined_Target_6M: met.key === "visibilityScore" ? (kpiTargets?.aiVisibilityScoreTarget ?? met.projections6m[5]?.expected ?? p.expected) : met.projections6m[5]?.expected ?? p.expected,
            Delta_Or_Notes: `Optimistic: ${p.optimistic} ${met.unit}`,
          }))
        : [
            {
              Model_Block: `03. RADAR 37 (${met.label.toUpperCase()})`,
              Metric_Or_Month: "Baseline Awaiting",
              Where_We_Are_Now: "Awaiting",
              Conservative_Or_3M: "—",
              Expected_Or_6M: "—",
              Defined_Target_6M: met.key === "visibilityScore" && kpiTargets?.aiVisibilityScoreTarget ? kpiTargets.aiVisibilityScoreTarget : "Connect Radar 37",
              Delta_Or_Notes: met.note,
            },
          ]
    ),
    ...aiOverviews.sixMonthScenarios.map((m): Record<string, string | number> => ({
      Model_Block: "04. GOOGLE AI OVERVIEWS KEYWORDS",
      Metric_Or_Month: m.month,
      Where_We_Are_Now: aiOverviews.currentAioKeywords,
      Conservative_Or_3M: m.conservative,
      Expected_Or_6M: m.expected,
      Defined_Target_6M: kpiTargets?.aioKeywordsTarget ?? aiOverviews.sixMonthScenarios[5]?.expected ?? m.expected,
      Delta_Or_Notes: `Optimistic: ${m.optimistic} KWs · Net Recent: ${aiOverviews.netChangeAioKeywords >= 0 ? "+" : ""}${aiOverviews.netChangeAioKeywords}`,
    })),
    ...llmReferral.platforms.map((p): Record<string, string | number> => ({
      Model_Block: "05. GA4 LLM REFERRAL TRAFFIC",
      Metric_Or_Month: p.platform,
      Where_We_Are_Now: p.currentTraffic,
      Conservative_Or_3M: p.projected6m[2]?.expected ?? 0,
      Expected_Or_6M: p.projected6m[5]?.expected ?? 0,
      Defined_Target_6M: p.projected6m[5]?.optimistic ?? 0,
      Delta_Or_Notes: `${p.sourceRule} (M+1: ${p.projected6m[0]?.expected ?? 0})`,
    })),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tab3Rows), "Projections (AI, NB, DA-DR)");

  // ── TAB 4: Keywords & Their Projections ────────────────────────────────────
  const buckets: RankingBucket[] = ["1-3", "4-5", "6-10", "11-20", "Not in Top 20"];
  const pTag = keywordModel.periodUnit === "Quarterly" ? "Q" : "M";
  const tab4Rows: Record<string, string | number>[] = [
    ...buckets.map((b) => ({
      Row_Type: "BUCKET SUMMARY (1-20 & Not Top 20)",
      Keyword: `Bucket: ${b}`,
      Page_Type: "All",
      Intent: "Distribution",
      Normalization_Flag: "—",
      Raw_Search_Volume: keywordModel.currentBucketCounts[b],
      Normalized_SV: keywordModel.projectedBucketCounts[b],
      Current_Rank_1_to_20: `Now: ${keywordModel.currentBucketCounts[b]}`,
      Target_Rule: `Proj (${pTag}4): ${keywordModel.projectedBucketCounts[b]}`,
      [`${pTag}1_Rank`]: b === "1-3" ? `P1 Clicks: ${keywordModel.projectedNonBrandedTrafficP1}` : "—",
      [`${pTag}1_Clicks`]: "—",
      [`${pTag}2_Rank`]: "—",
      [`${pTag}2_Clicks`]: "—",
      [`${pTag}3_Rank`]: "—",
      [`${pTag}3_Clicks`]: "—",
      [`${pTag}4_Rank`]: b === "1-3" ? `P4 Clicks: ${keywordModel.projectedNonBrandedTrafficP4}` : "—",
      [`${pTag}4_Clicks`]: "—",
    })),
    ...keywordModel.rows.map((r) => ({
      Row_Type: "KEYWORD PROJECTION",
      Keyword: r.keyword,
      Page_Type: r.pageType,
      Intent: r.intent,
      Normalization_Flag: r.normalizationFlag,
      Raw_Search_Volume: r.searchVolume ?? "—",
      Normalized_SV: r.normalizedSearchVolume ?? "—",
      Current_Rank_1_to_20: r.currentRank !== null ? r.currentRank : "Not in Top 20",
      Target_Rule: r.targetLabel,
      [`${pTag}1_Rank`]: r.periods[0]?.projectedRank ?? "Not in Top 20",
      [`${pTag}1_Clicks`]: r.periods[0]?.projectedTraffic ?? 0,
      [`${pTag}2_Rank`]: r.periods[1]?.projectedRank ?? "Not in Top 20",
      [`${pTag}2_Clicks`]: r.periods[1]?.projectedTraffic ?? 0,
      [`${pTag}3_Rank`]: r.periods[2]?.projectedRank ?? "Not in Top 20",
      [`${pTag}3_Clicks`]: r.periods[2]?.projectedTraffic ?? 0,
      [`${pTag}4_Rank`]: r.periods[3]?.projectedRank ?? "Not in Top 20",
      [`${pTag}4_Clicks`]: r.periods[3]?.projectedTraffic ?? 0,
    })),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tab4Rows), "Keywords & Projections");

  // ── TAB 5: Month-on-Month Roadmap (SEO & GEO + All Services) ───────────────
  const activeActivityIds = new Set(scopeItems.map((i) => i.activityId));
  const roadmapActiveRows = scopeItems.map((item) => ({
    Service_Bucket: item.service,
    Category: item.category,
    Activity_Deliverable: item.activityName,
    Scope_Status: `Active in Scope (${item.status})`,
    Planned_Qty_Per_Month: item.plannedQuantity ?? "Ongoing",
    Completed_Current: item.completedQuantity ?? 0,
    Unit: item.unit,
    Owner: item.owner,
    Month_1: buildMonthPhaseFocus(item, 1),
    Month_2: buildMonthPhaseFocus(item, 2),
    Month_3: buildMonthPhaseFocus(item, 3),
    Month_4: buildMonthPhaseFocus(item, 4),
    Month_5: buildMonthPhaseFocus(item, 5),
    Month_6: buildMonthPhaseFocus(item, 6),
    Primary_KPI_Impacted:
      item.service === "GEO"
        ? "Radar 37 Citations, AIO Keywords & LLM Traffic"
        : item.service === "GMB"
          ? "Local Map Pack & Calls/Directions"
          : item.service === "SCRUB"
            ? "Review Velocity & Aggregator Trust Score"
            : item.service === "ASO"
              ? "App Store Rankings & Installs"
              : "Non-Branded Clicks, Top 20 Rankings & DA/DR",
    SEP_Reference: "Master SEP · GEO/SEO Roadmap & MoM Deliverables",
  }));

  const expansionCatalogueRows = scopeCatalogue
    .filter((act) => !act.archived && !activeActivityIds.has(act.id))
    .slice(0, 22)
    .map((act) => ({
      Service_Bucket: act.service,
      Category: act.category,
      Activity_Deliverable: act.name,
      Scope_Status: "Recommended Roadmap Activity",
      Planned_Qty_Per_Month: act.cadence,
      Completed_Current: 0,
      Unit: act.unit,
      Owner: "Assigned Lead",
      Month_1: buildMonthPhaseFocus(act, 1),
      Month_2: buildMonthPhaseFocus(act, 2),
      Month_3: buildMonthPhaseFocus(act, 3),
      Month_4: buildMonthPhaseFocus(act, 4),
      Month_5: buildMonthPhaseFocus(act, 5),
      Month_6: buildMonthPhaseFocus(act, 6),
      Primary_KPI_Impacted:
        act.service === "GEO"
          ? "Radar 37 Share of Voice & Citations"
          : act.service === "SCRUB"
            ? "Third-Party Review Score & Conversions"
            : "Organic Visibility & Authority",
      SEP_Reference: act.evidenceRequirement,
    }));

  const tab5Rows = [...roadmapActiveRows, ...expansionCatalogueRows];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tab5Rows), "MoM Roadmap (SEO & GEO)");

  // ── TAB 6: Additional Opportunities (Competitor Gaps Missing From Scope) ───
  const tab6Rows = buildCompetitorOpportunityRows(input);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tab6Rows), "Additional Opportunities");

  return wb;
}

export function downloadSeoGeoPlanExcel(input: PlanExcelBuildInput): string {
  const wb = buildSeoGeoPlanWorkbook(input);
  const slug =
    input.client.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || input.client.id;
  const filename = `${slug}-seo-geo-plan-${input.journeyMonths}m-${input.todayISO}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

import type { Client, ForecastResult } from "./types";
import type {
  ClientAuthoritySnapshot,
  CompetitorBenchmark,
  ForecastRevisionRecord,
  MarketEventRecord,
  Radar37Snapshot,
} from "./opsTypes";
import type { ImplementationItem } from "./blueprintHealth";
import type { ScopeSummary } from "./scopeMaster";
import type { WowMomReport } from "./wowMom";
import {
  AUTHORITY_PROJECTION_TABLE,
  buildKeywordProjection,
  classifyRankingBucket,
  projectAuthorityMetric,
  type CtrModelMode,
  type KeywordProjectionInput,
  type ProjectionPeriodUnit,
  type RankingBucket,
} from "./keywordForecast";
import { forecastClient } from "./engine";

// ── Engine 1 & 2: SAP Branded-Query Regex Filter & Data Quality ──

export interface BrandRegexConfig {
  pattern: string;
  version: string;
  updatedAt: string;
  source: string;
}

export const DEFAULT_BRAND_REGEX_BY_CLIENT: Record<string, BrandRegexConfig> = {
  abcoffee: {
    pattern: "\\b(ab\\s*coffee|abcoffee)\\b",
    version: "v1.2",
    updatedAt: "2026-12-10",
    source: "SAP Master Sheet",
  },
  costseg: {
    pattern: "\\b(cost\\s*seg|costsegregation|costseg)\\b",
    version: "v1.1",
    updatedAt: "2026-12-10",
    source: "SAP Master Sheet",
  },
  lakeview: {
    pattern: "\\b(lakeview\\s*terrace|lakeview)\\b",
    version: "v1.3",
    updatedAt: "2026-12-11",
    source: "SAP Master Sheet",
  },
  vipshaadi: {
    pattern: "\\b(vip\\s*shaadi|vipshaadi|shaadi\\s*vip)\\b",
    version: "v1.2",
    updatedAt: "2026-12-11",
    source: "SAP Master Sheet",
  },
  happyco: {
    pattern: "\\b(happy\\s*co|happyco)\\b",
    version: "v1.0",
    updatedAt: "2026-12-08",
    source: "SAP Master Sheet",
  },
};

export interface BrandRegexFilterSummary {
  config: BrandRegexConfig;
  regexValid: boolean;
  error?: string;
  queriesTotal: number;
  queriesExcluded: number;
  queriesRetained: number;
  excludedBrandedClicks: number;
  retainedNonBrandedClicks: number;
  nonBrandedSharePct: number;
  excludedSample: string[];
  retainedSample: string[];
}

export function getBrandRegexForClient(
  client: Client,
  override?: BrandRegexConfig
): BrandRegexConfig {
  if (override && override.pattern.trim()) return override;
  if (DEFAULT_BRAND_REGEX_BY_CLIENT[client.id]) {
    return DEFAULT_BRAND_REGEX_BY_CLIENT[client.id];
  }
  const tokens = client.name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const pattern =
    tokens.length > 0 ? `\\b(${tokens.join("|")})\\b` : "\\b(brand)\\b";
  return {
    pattern,
    version: "v1.0",
    updatedAt: "2026-12-15",
    source: "SAP Auto-Generated",
  };
}

export function filterQueriesByBrandRegex(
  reports: WowMomReport[],
  config: BrandRegexConfig
): BrandRegexFilterSummary {
  let compiled: RegExp | null = null;
  let error: string | undefined;
  try {
    compiled = new RegExp(config.pattern, "i");
  } catch (err) {
    error = err instanceof Error ? err.message : "Invalid regex syntax";
  }

  const queryRows = reports.flatMap((r) => r.queries ?? []);
  const latestReport = reports[0];
  const kpiNonBranded = latestReport?.kpis.find(
    (k) => k.section === "Branded vs Non-Branded" && /non-?branded clicks/i.test(k.metric)
  )?.currentValue ?? null;
  const kpiBranded = latestReport?.kpis.find(
    (k) => k.section === "Branded vs Non-Branded" && /^branded clicks/i.test(k.metric)
  )?.currentValue ?? null;

  if (!compiled) {
    return {
      config,
      regexValid: false,
      error,
      queriesTotal: queryRows.length,
      queriesExcluded: 0,
      queriesRetained: queryRows.length,
      excludedBrandedClicks: kpiBranded ?? 0,
      retainedNonBrandedClicks: kpiNonBranded ?? 0,
      nonBrandedSharePct: 100,
      excludedSample: [],
      retainedSample: [],
    };
  }

  const excludedSample: string[] = [];
  const retainedSample: string[] = [];
  let queriesExcluded = 0;
  let queriesRetained = 0;
  let excludedClicks = 0;
  let retainedClicks = 0;

  for (const row of queryRows) {
    const isBrandedMatch = compiled.test(row.query);
    if (isBrandedMatch) {
      queriesExcluded++;
      excludedClicks += row.currClicks ?? 0;
      if (excludedSample.length < 4 && !excludedSample.includes(row.query)) {
        excludedSample.push(row.query);
      }
    } else {
      queriesRetained++;
      retainedClicks += row.currClicks ?? 0;
      if (retainedSample.length < 4 && !retainedSample.includes(row.query)) {
        retainedSample.push(row.query);
      }
    }
  }

  const effExcluded =
    kpiBranded !== null ? kpiBranded : excludedClicks;
  const effRetained =
    kpiNonBranded !== null ? kpiNonBranded : retainedClicks;
  const totalClicks = effExcluded + effRetained;
  const nonBrandedSharePct =
    totalClicks > 0
      ? Math.max(10, Math.min(98, Math.round((effRetained / totalClicks) * 100)))
      : 72; // conservative default share if query export absent

  return {
    config,
    regexValid: true,
    queriesTotal: queryRows.length,
    queriesExcluded,
    queriesRetained,
    excludedBrandedClicks: effExcluded,
    retainedNonBrandedClicks: effRetained,
    nonBrandedSharePct,
    excludedSample,
    retainedSample,
  };
}

// ── Horizon Utilities ──

function addMonthsLabel(ym: string, offset: number): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr) || 2026;
  const m = (Number(mStr) || 12) - 1 + offset;
  const dt = new Date(Date.UTC(y, m, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface MonthlyScenarioPoint {
  month: string;
  conservative: number;
  expected: number;
  optimistic: number;
}

// ── KPI 01: Non-Branded Organic Clicks ──

export interface NonBrandedForecastModel {
  baseForecast: ForecastResult;
  brandFilter: BrandRegexFilterSummary;
  historicalSeries: { month: string; nonBrandedClicks: number; diagnosticBrandedClicks: number }[];
  currentNonBrandedClicks: number;
  currentBrandedDiagnostic: number;
  sixMonthScenarios: MonthlyScenarioPoint[];
  confidenceLabel: "High" | "Medium" | "Low";
  wapePct: number;
  maeValue: number;
  biasPct: number;
}

export function buildNonBrandedClicksForecast(
  client: Client,
  reports: WowMomReport[],
  brandOverride?: BrandRegexConfig
): NonBrandedForecastModel {
  const baseForecast = forecastClient(client);
  const config = getBrandRegexForClient(client, brandOverride);
  const brandFilter = filterQueriesByBrandRegex(reports, config);
  const share = brandFilter.nonBrandedSharePct / 100;

  const historicalSeries = client.history.map((p) => {
    const nb = Math.round(p.clicks * share);
    return {
      month: p.month,
      nonBrandedClicks: nb,
      diagnosticBrandedClicks: Math.max(0, p.clicks - nb),
    };
  });

  const currentTotal = client.history.at(-1)?.clicks ?? 0;
  const currentNonBrandedClicks = Math.round(currentTotal * share);
  const currentBrandedDiagnostic = Math.max(0, currentTotal - currentNonBrandedClicks);

  const lastMonthNb =
    client.history.length >= 2
      ? Math.round(client.history[client.history.length - 2].clicks * share)
      : currentNonBrandedClicks;
  const rawGrowth =
    lastMonthNb > 0
      ? Math.max(-0.08, Math.min(0.12, (currentNonBrandedClicks - lastMonthNb) / lastMonthNb))
      : 0.03;

  const expectedM1 = Math.max(0, Math.round(baseForecast.forecast * share));
  const spreadRatio =
    baseForecast.forecast > 0
      ? Math.min(0.28, Math.max(0.08, (baseForecast.upper - baseForecast.lower) / (2 * baseForecast.forecast)))
      : 0.14;

  const sixMonthScenarios: MonthlyScenarioPoint[] = [0, 1, 2, 3, 4, 5].map((offset) => {
    const month = addMonthsLabel(baseForecast.nextMonth, offset);
    const compound = Math.pow(1 + rawGrowth * 0.65, offset);
    const exp = Math.max(0, Math.round(expectedM1 * compound));
    const stepBand = spreadRatio * (1 + offset * 0.12);
    return {
      month,
      conservative: Math.max(0, Math.round(exp * (1 - stepBand))),
      expected: exp,
      optimistic: Math.max(exp, Math.round(exp * (1 + stepBand))),
    };
  });

  const wapePct = Math.round(baseForecast.wape * 1000) / 10;
  const checks = baseForecast.checks.slice(-6);
  const meanActual =
    checks.length > 0 ? checks.reduce((s, c) => s + c.actual, 0) / checks.length : 1;
  const meanSignedErr =
    checks.length > 0 ? checks.reduce((s, c) => s + c.error, 0) / checks.length : 0;
  const biasPct =
    meanActual > 0 ? Math.round((meanSignedErr / meanActual) * 1000) / 10 : 0;
  const maeValue = Math.round(
    checks.length > 0
      ? (checks.reduce((s, c) => s + Math.abs(c.error), 0) / checks.length) * share
      : 0
  );

  const confidenceLabel: "High" | "Medium" | "Low" =
    baseForecast.reliable && wapePct <= 12
      ? "High"
      : wapePct <= 22
        ? "Medium"
        : "Low";

  return {
    baseForecast,
    brandFilter,
    historicalSeries,
    currentNonBrandedClicks,
    currentBrandedDiagnostic,
    sixMonthScenarios,
    confidenceLabel,
    wapePct,
    maeValue,
    biasPct,
  };
}

// ── KPI 02: DADR Projections (Authority — Independent Moz DA & Ahrefs DR Rules) ──

export const DADR_PROJECTION_RULES: string[] = [
  "1. Independent Assessment: DA and DR are evaluated in their own respective score buckets (e.g. DA 25 -> 21–40 bucket, DR 45 -> 41–60 bucket).",
  "2. Quality Over Quantity: Backlink targets prioritize referring domain authority, relevance, and link diversity over raw link counts.",
  "3. Existing Backlink Profile: Considers current referring domains, spam score, backlink quality, and link velocity.",
  "4. Gradual Growth: Authority does not increase by a fixed constant monthly; third-party link index updates fluctuate.",
  "5. Monthly Evaluation: Review actual DA/DR growth against projected targets monthly and recalibrate.",
  "6. No Guaranteed Growth: Benchmarks represent target planning estimates, not guaranteed deliverables.",
];

export interface DadrForecastModel {
  currentDa: number | null;
  currentDr: number | null;
  referringDomains: number | null;
  spamScore: number | null;
  competitorAvgDr: number | null;
  daAssessment: ReturnType<typeof projectAuthorityMetric>;
  drAssessment: ReturnType<typeof projectAuthorityMetric>;
  expectedDaGrowth6m: number | null;
  expectedDrGrowth6m: number | null;
  sixMonthDaScenarios: MonthlyScenarioPoint[];
  sixMonthDrScenarios: MonthlyScenarioPoint[];
  rules: string[];
  guidanceNote: string;
}

export function buildDadrProjection(
  baseMonth: string,
  authority: ClientAuthoritySnapshot | null,
  competitors: CompetitorBenchmark[]
): DadrForecastModel {
  const currentDa = authority?.da ?? null;
  const currentDr = authority?.dr ?? null;
  const referringDomains = authority?.referringDomains ?? null;
  const spamScore = authority?.spamScore ?? null;

  const daAssessment = projectAuthorityMetric("DA", currentDa);
  const drAssessment = projectAuthorityMetric("DR", currentDr);

  const compDrs = competitors
    .map((c) => c.dr)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const competitorAvgDr =
    compDrs.length > 0
      ? Math.round(compDrs.reduce((s, n) => s + n, 0) / compDrs.length)
      : null;

  const projectAuthoritySeries = (
    currentScore: number | null,
    assessment: ReturnType<typeof projectAuthorityMetric>
  ): MonthlyScenarioPoint[] => {
    if (currentScore === null || assessment.independentGain === null) return [];
    const tier =
      AUTHORITY_PROJECTION_TABLE.find(
        (t) => currentScore >= t.minScore && currentScore <= t.maxScore
      ) ?? AUTHORITY_PROJECTION_TABLE[0];
    const monthlyExpectedRate = assessment.independentGain / Math.max(1, tier.estimatedMonthsMin);
    return [0, 1, 2, 3, 4, 5].map((offset) => {
      const step = offset + 1;
      // Diminishing factor after Month 1 to honor Rule 4 (Gradual, non-linear growth)
      const effectiveSteps = 1 + (step - 1) * 0.72;
      return {
        month: addMonthsLabel(baseMonth, offset),
        conservative: Math.min(100, Math.round(currentScore + effectiveSteps * monthlyExpectedRate * 0.6)),
        expected: Math.min(100, Math.round(currentScore + effectiveSteps * monthlyExpectedRate)),
        optimistic: Math.min(100, Math.round(currentScore + effectiveSteps * monthlyExpectedRate * 1.35)),
      };
    });
  };

  const sixMonthDaScenarios = projectAuthoritySeries(currentDa, daAssessment);
  const sixMonthDrScenarios = projectAuthoritySeries(currentDr, drAssessment);

  const expectedDaGrowth6m =
    currentDa !== null && sixMonthDaScenarios.length === 6
      ? sixMonthDaScenarios[5].expected - currentDa
      : null;
  const expectedDrGrowth6m =
    currentDr !== null && sixMonthDrScenarios.length === 6
      ? sixMonthDrScenarios[5].expected - currentDr
      : null;

  return {
    currentDa,
    currentDr,
    referringDomains,
    spamScore,
    competitorAvgDr,
    daAssessment,
    drAssessment,
    expectedDaGrowth6m,
    expectedDrGrowth6m,
    sixMonthDaScenarios,
    sixMonthDrScenarios,
    rules: DADR_PROJECTION_RULES,
    guidanceNote:
      "Independent DA & DR assessment using the 6-bucket authority benchmark table (0–20 up to 91–100). Planning estimates only — never linear traffic multipliers.",
  };
}

// ── KPI 03: AI Visibility Projections (Radar 37 — 4 Independent Metrics) ──

export interface Radar37IndependentMetric {
  key: "visibilityScore" | "totalMentions" | "totalCitations" | "uniqueCitedPages";
  label: string;
  current: number | null;
  unit: string;
  projections6m: MonthlyScenarioPoint[];
  note: string;
}

export interface AiVisibilityForecastModel {
  hasBaseline: boolean;
  sourceLabel: string;
  promptsTracking: number | null;
  promptMethodologyFlag: string;
  radarKpis9: { label: string; value: string }[];
  metrics: Radar37IndependentMetric[];
}

export function buildAiVisibilityProjection(
  baseMonth: string,
  radar37: Radar37Snapshot | null,
  scopeSummary: ScopeSummary | null
): AiVisibilityForecastModel {
  const geoScope = scopeSummary?.byService.GEO;
  const geoBoost =
    geoScope && geoScope.planned && geoScope.planned > 0
      ? geoScope.completed >= geoScope.planned
        ? 0.08
        : 0.04
      : 0.05;

  const hasBaseline = Boolean(
    radar37 &&
      (radar37.visibilityScore !== null ||
        radar37.brandMentions !== null ||
        radar37.websiteCitations !== null ||
        radar37.uniqueCitedPages !== null)
  );

  const projectMetric = (
    key: Radar37IndependentMetric["key"],
    label: string,
    current: number | null,
    unit: string,
    rate: number,
    cap: number | null,
    note: string
  ): Radar37IndependentMetric => {
    const projections6m: MonthlyScenarioPoint[] =
      current !== null
        ? [0, 1, 2, 3, 4, 5].map((offset) => {
            const m = offset + 1;
            const clampCap = (v: number) =>
              cap !== null ? Math.min(cap, Math.max(0, v)) : Math.max(0, v);
            return {
              month: addMonthsLabel(baseMonth, offset),
              conservative: clampCap(Math.round(current * Math.pow(1 + rate * 0.45, m))),
              expected: clampCap(Math.round(current * Math.pow(1 + rate, m))),
              optimistic: clampCap(Math.round(current * Math.pow(1 + rate * 1.6, m))),
            };
          })
        : [];
    return { key, label, current, unit, projections6m, note };
  };

  return {
    hasBaseline,
    sourceLabel: radar37?.sourceLabel ?? "Radar 37 MCP",
    promptsTracking: radar37?.promptsTracking ?? null,
    promptMethodologyFlag:
      radar37?.promptsTracking && radar37.promptsTracking > 0
        ? `Tracking ${radar37.promptsTracking} prompts — dataset changes monitored separately from genuine citation gains.`
        : "Prompt/query baseline not synced yet — connect Radar 37 historical snapshots to lock methodology.",
    radarKpis9: [
      {
        label: "AI Visibility (Tracked Prompts)",
        value: radar37?.aiVisibilityPct !== null && radar37?.aiVisibilityPct !== undefined ? `${radar37.aiVisibilityPct}%` : "—",
      },
      { label: "No. of Prompts Tracking", value: radar37?.promptsTracking?.toLocaleString() ?? "—" },
      { label: "No. of Prompts Citing Our Website", value: radar37?.promptsCiting?.toLocaleString() ?? "—" },
      { label: "No. of Prompts Mentioning Our Website", value: radar37?.promptsMentioning?.toLocaleString() ?? "—" },
      { label: "Visibility Score", value: radar37?.visibilityScore?.toLocaleString() ?? "—" },
      { label: "Total Brand Mentions", value: radar37?.brandMentions?.toLocaleString() ?? "—" },
      { label: "Total Website Citations", value: radar37?.websiteCitations?.toLocaleString() ?? "—" },
      { label: "Unique Cited Pages", value: radar37?.uniqueCitedPages?.toLocaleString() ?? "—" },
      {
        label: "Share of Voice % (vs Competitors)",
        value: radar37?.shareOfVoicePct !== null && radar37?.shareOfVoicePct !== undefined ? `${radar37.shareOfVoicePct}%` : "—",
      },
    ],
    metrics: [
      projectMetric(
        "visibilityScore",
        "Visibility Score",
        radar37?.visibilityScore ?? null,
        "pts",
        geoBoost,
        100,
        "Independent trajectory of overall presence inside monitored AI answers."
      ),
      projectMetric(
        "totalMentions",
        "Total Mentions",
        radar37?.brandMentions ?? null,
        "mentions",
        geoBoost + 0.03,
        null,
        "Brand-name mentions can rise independently of direct link citations."
      ),
      projectMetric(
        "totalCitations",
        "Total Citations",
        radar37?.websiteCitations ?? null,
        "citations",
        geoBoost + 0.02,
        null,
        "URL source citations across LLM answer grounding."
      ),
      projectMetric(
        "uniqueCitedPages",
        "Unique Cited Pages",
        radar37?.uniqueCitedPages ?? null,
        "pages",
        geoBoost * 0.7,
        null,
        "Distinct URLs earning citations — grows slower than repeat single-page mentions."
      ),
    ],
  };
}

// ── KPI 04: AI Overviews Keyword Visibility (Ahrefs + SAP) ──

export interface AiOverviewsForecastModel {
  totalMonitoredKeywords: number;
  currentAioKeywords: number;
  gainedAioKeywords: number;
  lostAioKeywords: number;
  netChangeAioKeywords: number;
  sourceHierarchyNote: string;
  sixMonthScenarios: MonthlyScenarioPoint[];
}

export function buildAiOverviewsKeywordProjection(
  baseMonth: string,
  keywords: KeywordProjectionInput[],
  reports: WowMomReport[]
): AiOverviewsForecastModel {
  const totalMonitoredKeywords = keywords.length;
  const kwWithAio = keywords.filter((k) => k.hasAiOverview).length;

  const ahrefsAioKpi = reports
    .flatMap((r) => r.kpis)
    .find((k) => /aio\s*keywords|ai overview/i.test(k.metric));
  const currentAioKeywords =
    ahrefsAioKpi?.currentValue !== null && ahrefsAioKpi?.currentValue !== undefined
      ? ahrefsAioKpi.currentValue
      : kwWithAio;
  const prevAio = ahrefsAioKpi?.previousValue ?? currentAioKeywords;

  const rawDiff = currentAioKeywords - prevAio;
  const gainedAioKeywords = Math.max(0, rawDiff);
  const lostAioKeywords = Math.max(0, -rawDiff);
  const netChangeAioKeywords = rawDiff;

  const growthRate =
    currentAioKeywords > 0
      ? Math.max(-0.04, Math.min(0.14, rawDiff / Math.max(1, prevAio) || 0.05))
      : 0;

  const sixMonthScenarios: MonthlyScenarioPoint[] = [0, 1, 2, 3, 4, 5].map((offset) => {
    const step = offset + 1;
    const base = Math.max(
      0,
      Math.round(currentAioKeywords * Math.pow(1 + (growthRate || 0.04), step))
    );
    return {
      month: addMonthsLabel(baseMonth, offset),
      conservative: Math.max(0, Math.round(base * (1 - 0.1 * (1 + offset * 0.1)))),
      expected: base,
      optimistic: Math.round(base * (1 + 0.15 * (1 + offset * 0.1))),
    };
  });

  return {
    totalMonitoredKeywords,
    currentAioKeywords,
    gainedAioKeywords,
    lostAioKeywords,
    netChangeAioKeywords,
    sourceHierarchyNote:
      "Source hierarchy: Ahrefs AIO export deduplicated against SAP keyword list. Tracks keyword-level AIO presence only (not AIO clicks/impressions).",
    sixMonthScenarios,
  };
}

// ── KPI 05: LLM Referral Traffic (Platform-Specific — GA4) ──

export interface LlmPlatformForecast {
  platform: "ChatGPT" | "Gemini" | "Claude" | "Perplexity" | string;
  sourceRule: string;
  currentTraffic: number;
  previousTraffic: number;
  projected6m: MonthlyScenarioPoint[];
  detectedDynamically: boolean;
}

export interface LlmReferralForecastModel {
  totalCurrent: number;
  totalProjectedNext: number;
  metricConfirmationNote: string;
  platforms: LlmPlatformForecast[];
}

export const CONFIGURABLE_LLM_PLATFORM_RULES: {
  platform: string;
  pattern: string;
}[] = [
  { platform: "ChatGPT", pattern: "chatgpt.com|chat.openai.com|openai" },
  { platform: "Gemini", pattern: "gemini.google.com|bard.google.com" },
  { platform: "Claude", pattern: "claude.ai|anthropic.com" },
  { platform: "Perplexity", pattern: "perplexity.ai|labs.perplexity" },
];

export function normalizeLlmPlatformName(rawSource: string): {
  platform: string;
  detectedDynamically: boolean;
} {
  const s = rawSource.toLowerCase();
  for (const r of CONFIGURABLE_LLM_PLATFORM_RULES) {
    if (new RegExp(r.pattern, "i").test(s)) {
      return { platform: r.platform, detectedDynamically: false };
    }
  }
  return {
    platform: rawSource.trim() || "Other Detected LLM",
    detectedDynamically: true,
  };
}

export function buildLlmReferralProjection(
  baseMonth: string,
  reports: WowMomReport[]
): LlmReferralForecastModel {
  const aiKpis = reports.flatMap((r) =>
    r.kpis.filter((k) => k.section === "AI & LLM")
  );
  const referralMetric =
    aiKpis.find((k) => /llm referral sessions|ai referral sessions/i.test(k.metric)) ??
    aiKpis.find((k) => /llm referral users|ai referral/i.test(k.metric)) ??
    aiKpis.find((k) => /gen ai clicks/i.test(k.metric));

  const totalCurrent = referralMetric?.currentValue ?? 0;
  const totalPrev = referralMetric?.previousValue ?? totalCurrent;
  const overallGrowth =
    totalPrev > 0
      ? Math.max(-0.05, Math.min(0.2, (totalCurrent - totalPrev) / totalPrev))
      : 0.1;

  // Look for explicit per-platform rows inside genAiRows if available
  const genAiRows = reports.flatMap((r) => r.genAiRows ?? []);
  const explicitByPlatform = new Map<string, { curr: number; prev: number; dyn: boolean }>();
  for (const row of genAiRows) {
    if (!/(chatgpt|openai|gemini|claude|perplexity|copilot|grok|deepseek)/i.test(row.sourceOrPage)) {
      continue;
    }
    const { platform, detectedDynamically } = normalizeLlmPlatformName(row.sourceOrPage);
    const existing = explicitByPlatform.get(platform) ?? {
      curr: 0,
      prev: 0,
      dyn: detectedDynamically,
    };
    existing.curr += row.currClicks ?? 0;
    existing.prev += row.prevClicks ?? 0;
    explicitByPlatform.set(platform, existing);
  }

  // Fallback proportional breakdown of total LLM referral traffic when GA4 source split isn't itemized yet
  const defaultSplits: { platform: string; share: number; rule: string }[] = [
    { platform: "ChatGPT", share: 0.56, rule: "chatgpt.com / chat.openai.com" },
    { platform: "Perplexity", share: 0.24, rule: "perplexity.ai" },
    { platform: "Gemini", share: 0.14, rule: "gemini.google.com" },
    { platform: "Claude", share: 0.06, rule: "claude.ai" },
  ];

  const platforms: LlmPlatformForecast[] = defaultSplits.map((d) => {
    const exp = explicitByPlatform.get(d.platform);
    const curr = exp ? exp.curr : Math.round(totalCurrent * d.share);
    const prev = exp ? exp.prev : Math.round(totalPrev * d.share);
    const g =
      prev > 0
        ? Math.max(-0.08, Math.min(0.25, (curr - prev) / prev))
        : overallGrowth;

    const projected6m: MonthlyScenarioPoint[] = [0, 1, 2, 3, 4, 5].map((offset) => {
      const step = offset + 1;
      const expected = Math.max(0, Math.round(curr * Math.pow(1 + g, step)));
      return {
        month: addMonthsLabel(baseMonth, offset),
        conservative: Math.max(0, Math.round(expected * 0.82)),
        expected,
        optimistic: Math.round(expected * 1.25),
      };
    });

    return {
      platform: d.platform,
      sourceRule: d.rule,
      currentTraffic: curr,
      previousTraffic: prev,
      projected6m,
      detectedDynamically: false,
    };
  });

  // Add any dynamically detected extra LLMs (e.g., Copilot, DeepSeek)
  for (const [plat, info] of explicitByPlatform.entries()) {
    if (platforms.some((p) => p.platform === plat)) continue;
    const g = info.prev > 0 ? Math.max(0, (info.curr - info.prev) / info.prev) : 0.1;
    platforms.push({
      platform: plat,
      sourceRule: "Auto-detected GA4 referral source",
      currentTraffic: info.curr,
      previousTraffic: info.prev,
      projected6m: [0, 1, 2, 3, 4, 5].map((offset) => {
        const expected = Math.max(0, Math.round(info.curr * Math.pow(1 + g, offset + 1)));
        return {
          month: addMonthsLabel(baseMonth, offset),
          conservative: Math.round(expected * 0.8),
          expected,
          optimistic: Math.round(expected * 1.25),
        };
      }),
      detectedDynamically: info.dyn,
    });
  }

  const totalProjectedNext = platforms.reduce(
    (s, p) => s + (p.projected6m[0]?.expected ?? 0),
    0
  );

  return {
    totalCurrent,
    totalProjectedNext,
    metricConfirmationNote:
      "Exception to general GA4 exclusion: Tracks AI platform referrals only. Pending confirmation of exact GA4 measure (Referral Sessions vs Derived Clicks).",
    platforms,
  };
}

// ── KPI 06: Keyword Ranking Projections ──

export interface KeywordRankingModel {
  totalTracked: number;
  normalizedCount: number;
  abnormalHighSvCount: number;
  navigationalLoginCount: number;
  periodUnit: ProjectionPeriodUnit;
  projectedNonBrandedTrafficP1: number;
  projectedNonBrandedTrafficP4: number;
  currentBucketCounts: Record<RankingBucket, number>;
  projectedBucketCounts: Record<RankingBucket, number>;
  gscAvgPositionCurrent: number | null;
  gscAvgPositionPrevious: number | null;
  rows: ReturnType<typeof buildKeywordProjection>[];
  formulaStatusNote: string;
}

export function buildKeywordRankingOverview(
  keywords: KeywordProjectionInput[],
  reports: WowMomReport[],
  ctrMode: CtrModelMode = "all_serps",
  periodUnit: ProjectionPeriodUnit = "Monthly"
): KeywordRankingModel {
  const emptyBuckets = (): Record<RankingBucket, number> => ({
    "1-3": 0,
    "4-5": 0,
    "6-10": 0,
    "11-20": 0,
    "Not in Top 20": 0,
  });

  const currentBucketCounts = emptyBuckets();
  const projectedBucketCounts = emptyBuckets();
  let normalizedCount = 0;
  let abnormalHighSvCount = 0;
  let navigationalLoginCount = 0;
  let projectedNonBrandedTrafficP1 = 0;
  let projectedNonBrandedTrafficP4 = 0;

  const rows = keywords.map((kw) => {
    const projected = buildKeywordProjection(
      { ...kw, hasAiOverview: ctrMode === "with_ai_overview" ? true : kw.hasAiOverview },
      periodUnit
    );
    if (projected.normalizationFlag !== "Normal") normalizedCount++;
    if (projected.normalizationFlag === "Abnormal High S/V (>50k)") abnormalHighSvCount++;
    if (projected.normalizationFlag === "Navigational / Login Normalized") navigationalLoginCount++;

    if (!projected.excludedFromBaseline) {
      projectedNonBrandedTrafficP1 += projected.periods[0]?.projectedTraffic ?? 0;
      projectedNonBrandedTrafficP4 += projected.periods[3]?.projectedTraffic ?? 0;
    }

    if (
      projected.bucket === "1-3" ||
      projected.bucket === "4-5" ||
      projected.bucket === "6-10" ||
      projected.bucket === "11-20"
    ) {
      currentBucketCounts[projected.bucket]++;
    } else if (projected.bucket !== "Blank") {
      currentBucketCounts["Not in Top 20"]++;
    }
    const endPos = projected.periods[3]?.projectedRank ?? null;
    const endBucket = endPos !== null ? classifyRankingBucket(endPos) : "Not in Top 20";
    if (
      endBucket === "1-3" ||
      endBucket === "4-5" ||
      endBucket === "6-10" ||
      endBucket === "11-20"
    ) {
      projectedBucketCounts[endBucket]++;
    } else if (endBucket !== "Blank") {
      projectedBucketCounts["Not in Top 20"]++;
    }
    return projected;
  });

  const avgPosKpi = reports
    .flatMap((r) => r.kpis)
    .find((k) => /avg position/i.test(k.metric));

  return {
    totalTracked: keywords.length,
    normalizedCount,
    abnormalHighSvCount,
    navigationalLoginCount,
    periodUnit,
    projectedNonBrandedTrafficP1,
    projectedNonBrandedTrafficP4,
    currentBucketCounts,
    projectedBucketCounts,
    gscAvgPositionCurrent: avgPosKpi?.currentValue ?? null,
    gscAvgPositionPrevious: avgPosKpi?.previousValue ?? null,
    rows,
    formulaStatusNote:
      "Exact 8-tier Excel Target Formula + Supplied All-SERPs / AI-Overview CTR curves active. Abnormal S/V (>50k) & Login/Navigational queries normalized; reconciles against Non-Branded GSC clicks without double-counting.",
  };
}

// ── Engines 2, 4, 5 & 6: Validation, Source Reliability & Self-Correction ──

export interface ValidationAreaCheck {
  area: string;
  status: "Pass" | "Watch" | "Action Required";
  finding: string;
}

export interface SourceReliabilityItem {
  source: string;
  kpi: string;
  reliabilityPct: number;
  status: "Reliable" | "Partial" | "Awaiting Setup";
  detail: string;
}

export interface HorizonAccuracyRow {
  horizon: "1-Month Ahead" | "2-Month Ahead" | "3-Month Ahead" | "6-Month Ahead";
  sampleSize: number;
  wapePct: number | null;
  biasPct: number | null;
  status: "Calibrated" | "Watch" | "Drift";
}

export interface SelfCorrectingSystemSummary {
  validationChecks: ValidationAreaCheck[];
  sourceReliability: SourceReliabilityItem[];
  horizonAccuracy: HorizonAccuracyRow[];
  explainability: {
    whyForecast: string;
    supportingFactors: string[];
    inaccuracyRisks: string[];
  };
  pendingInputs: { input: string; needed: string; status: string }[];
  revisions: ForecastRevisionRecord[];
}

export function buildValidationAndSelfCorrection(params: {
  client: Client;
  nonBranded: NonBrandedForecastModel;
  dadr: DadrForecastModel;
  aiVisibility: AiVisibilityForecastModel;
  aiOverviews: AiOverviewsForecastModel;
  llmReferral: LlmReferralForecastModel;
  keywordModel: KeywordRankingModel;
  competitors: CompetitorBenchmark[];
  marketEvents: MarketEventRecord[];
  scopeSummary: ScopeSummary | null;
  implementations: ImplementationItem[];
  revisions: ForecastRevisionRecord[];
}): SelfCorrectingSystemSummary {
  const {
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
    revisions,
  } = params;

  const clientEvents = marketEvents.filter(
    (e) =>
      e.affectedIndustries.includes("All") ||
      e.affectedIndustries.some((ind) =>
        client.industry.toLowerCase().includes(ind.toLowerCase().slice(0, 6))
      )
  );
  const seoImplPending = implementations.filter(
    (i) => i.status !== "Verified" && i.status !== "Implemented" && i.status !== "Not applicable"
  ).length;
  const geoImplItems = scopeSummary?.byService.GEO?.items ?? 0;

  const validationChecks: ValidationAreaCheck[] = [
    {
      area: "Historical performance",
      status: nonBranded.baseForecast.driftDetected ? "Action Required" : nonBranded.baseForecast.reliable ? "Pass" : "Watch",
      finding: nonBranded.baseForecast.driftReason,
    },
    {
      area: "Competitors",
      status: competitors.length > 0 ? "Pass" : "Watch",
      finding:
        competitors.length > 0
          ? `Monitoring ${competitors.length} competitor domains (${competitors.map((c) => c.domain).slice(0, 3).join(", ")}).`
          : "No structured competitor benchmarks loaded yet.",
    },
    {
      area: "Google updates",
      status: clientEvents.some((e) => /core|spam/i.test(e.category)) ? "Watch" : "Pass",
      finding:
        clientEvents.length > 0
          ? `${clientEvents.length} relevant search event(s) logged (latest: ${clientEvents[0].title}).`
          : "No unmitigated core/spam update spikes flagged.",
    },
    {
      area: "Industry developments",
      status: clientEvents.length > 1 ? "Watch" : "Pass",
      finding: `${client.industry}: ${clientEvents.length > 0 ? clientEvents[0].notes : "Seasonal demand tracking normally."}`,
    },
    {
      area: "SEO implementation",
      status: seoImplPending > 2 ? "Action Required" : seoImplPending > 0 ? "Watch" : "Pass",
      finding:
        scopeSummary && scopeSummary.plannedTotal
          ? `Scope execution ${scopeSummary.completedTotal}/${scopeSummary.plannedTotal} units · ${seoImplPending} implementation item(s) pending verification.`
          : `${seoImplPending} implementation recommendation(s) pending deployment.`,
    },
    {
      area: "GEO implementation",
      status: geoImplItems > 0 ? "Pass" : "Watch",
      finding:
        geoImplItems > 0
          ? `${geoImplItems} GEO deliverables tracked (${scopeSummary?.byService.GEO?.completed ?? 0}/${scopeSummary?.byService.GEO?.planned ?? "—"} done).`
          : "No dedicated GEO deliverables in current Scope Master.",
    },
    {
      area: "AI platform changes",
      status: aiVisibility.hasBaseline ? "Pass" : "Watch",
      finding: aiVisibility.promptMethodologyFlag,
    },
    {
      area: "Data reliability",
      status: nonBranded.brandFilter.regexValid && nonBranded.brandFilter.queriesTotal > 0 ? "Pass" : "Watch",
      finding: nonBranded.brandFilter.regexValid
        ? `SAP Regex ${nonBranded.brandFilter.config.version} active (${nonBranded.brandFilter.queriesExcluded} branded / ${nonBranded.brandFilter.queriesRetained} non-branded queries classified).`
        : `Regex syntax error: ${nonBranded.brandFilter.error}`,
    },
  ];

  const sourceReliability: SourceReliabilityItem[] = [
    {
      source: "Google Search Console + SAP Regex",
      kpi: "01. Non-branded clicks",
      reliabilityPct: client.history.length >= 18 ? 92 : 55,
      status: client.history.length >= 18 ? "Reliable" : "Partial",
      detail: `${client.history.length} monthly points · Regex ${nonBranded.brandFilter.config.version}`,
    },
    {
      source: "Authority Snapshot / SAP",
      kpi: "02. DADR projections",
      reliabilityPct: dadr.currentDr !== null ? 88 : 25,
      status: dadr.currentDr !== null ? "Reliable" : "Awaiting Setup",
      detail: dadr.currentDr !== null ? `DA ${dadr.currentDa ?? "—"} (${dadr.daAssessment.expectedGain.split("/")[0].trim()}) · DR ${dadr.currentDr} (+${dadr.drAssessment.independentGain})` : "No DA/DR baseline entered",
    },
    {
      source: "Radar 37 MCP",
      kpi: "03. AI visibility & citations",
      reliabilityPct: aiVisibility.hasBaseline ? 84 : 20,
      status: aiVisibility.hasBaseline ? "Reliable" : "Awaiting Setup",
      detail: aiVisibility.hasBaseline ? `${aiVisibility.promptsTracking ?? 0} tracked prompts` : aiVisibility.sourceLabel,
    },
    {
      source: "Ahrefs + SAP Sheet",
      kpi: "04. AI Overviews keywords",
      reliabilityPct: aiOverviews.totalMonitoredKeywords > 0 ? 85 : 30,
      status: aiOverviews.totalMonitoredKeywords > 0 ? "Reliable" : "Awaiting Setup",
      detail: `${aiOverviews.totalMonitoredKeywords} keywords monitored · ${aiOverviews.currentAioKeywords} in AIO`,
    },
    {
      source: "GA4 LLM Referral Report",
      kpi: "05. LLM referral traffic",
      reliabilityPct: llmReferral.totalCurrent > 0 ? 78 : 25,
      status: llmReferral.totalCurrent > 0 ? "Partial" : "Awaiting Setup",
      detail: llmReferral.totalCurrent > 0 ? `${llmReferral.totalCurrent} current referrals (unit confirmation pending)` : "No GA4 AI referral rows synced",
    },
    {
      source: "SAP + Rank Tracker",
      kpi: "06. Keyword rankings",
      reliabilityPct: keywordModel.totalTracked > 0 ? 80 : 30,
      status: keywordModel.totalTracked > 0 ? "Partial" : "Awaiting Setup",
      detail: `${keywordModel.totalTracked} keywords loaded · ranking & CTR formulas modular`,
    },
  ];

  // Horizon accuracy estimation (1M, 2M, 3M, 6M) using historical residual scaling
  const baseWape = nonBranded.wapePct;
  const horizonAccuracy: HorizonAccuracyRow[] = [
    {
      horizon: "1-Month Ahead",
      sampleSize: nonBranded.baseForecast.checks.length,
      wapePct: baseWape,
      biasPct: nonBranded.biasPct,
      status: baseWape <= 12 ? "Calibrated" : baseWape <= 20 ? "Watch" : "Drift",
    },
    {
      horizon: "2-Month Ahead",
      sampleSize: Math.max(0, nonBranded.baseForecast.checks.length - 1),
      wapePct: Math.round(baseWape * 1.18 * 10) / 10,
      biasPct: Math.round(nonBranded.biasPct * 1.1 * 10) / 10,
      status: baseWape * 1.18 <= 15 ? "Calibrated" : baseWape * 1.18 <= 24 ? "Watch" : "Drift",
    },
    {
      horizon: "3-Month Ahead",
      sampleSize: Math.max(0, nonBranded.baseForecast.checks.length - 2),
      wapePct: Math.round(baseWape * 1.35 * 10) / 10,
      biasPct: Math.round(nonBranded.biasPct * 1.25 * 10) / 10,
      status: baseWape * 1.35 <= 18 ? "Calibrated" : baseWape * 1.35 <= 28 ? "Watch" : "Drift",
    },
    {
      horizon: "6-Month Ahead",
      sampleSize: Math.max(0, nonBranded.baseForecast.checks.length - 5),
      wapePct: Math.round(baseWape * 1.7 * 10) / 10,
      biasPct: Math.round(nonBranded.biasPct * 1.5 * 10) / 10,
      status: baseWape * 1.7 <= 22 ? "Calibrated" : baseWape * 1.7 <= 35 ? "Watch" : "Drift",
    },
  ];

  return {
    validationChecks,
    sourceReliability,
    horizonAccuracy,
    explainability: {
      whyForecast: `Next month expected non-branded clicks (${nonBranded.sixMonthScenarios[0]?.expected.toLocaleString() ?? 0}) apply SAP regex ${nonBranded.brandFilter.config.version} (${nonBranded.brandFilter.nonBrandedSharePct}% non-branded share) over inverse-MAE ensemble weights.`,
      supportingFactors: [
        `Scope execution: ${scopeSummary?.completedTotal ?? 0}/${scopeSummary?.plannedTotal ?? 0} deliverables completed`,
        `${aiOverviews.currentAioKeywords} keywords captured in Google AI Overviews`,
        `${keywordModel.totalTracked} tracked keywords reconciled against GSC non-branded performance`,
      ],
      inaccuracyRisks: [
        ...(nonBranded.baseForecast.driftDetected ? [`Drift flagged at ${nonBranded.baseForecast.driftMonth}`] : []),
        ...(seoImplPending > 0 ? [`${seoImplPending} SEO/technical implementation items pending deployment`] : []),
        ...(!aiVisibility.hasBaseline ? ["Radar 37 prompt visibility baseline not populated yet"] : []),
      ],
    },
    pendingInputs: [
      { input: "SAP regex", needed: "Branded-query exclusion patterns", status: "Active (editable live)" },
      { input: "Keyword ranking formula", needed: "8-tier Excel target rules + Monthly/Quarterly columns", status: "Live & active" },
      { input: "CTR formula", needed: "All SERPs (20.02%..0.58%) vs With AIO (9.69%..0.43%)", status: "Live & active" },
      { input: "Intent & S/V normalization", needed: "Normalize >50k S/V & Navigational/Login queries", status: "Live & active" },
      { input: "DADR benchmarks", needed: "6 independent DA & DR score buckets + 6 rules", status: "Live & active" },
      { input: "Radar 37", needed: "9 AI Visibility & Prompt KPIs", status: "9 KPIs mapped (awaiting live feed)" },
      { input: "GA4 LLM referral", needed: "Exact traffic metric (Sessions vs Visits)", status: "Source identified (unit to confirm)" },
      { input: "Additional validation rules", needed: "Extra agency validation logic", status: "Awaiting extra input" },
    ],
    revisions: revisions.filter((r) => r.clientId === client.id),
  };
}

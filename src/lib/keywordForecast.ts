/**
 * Blueprint v1.1 SEO Keyword Projection, CTR Methodology, & DA/DR Forecasting
 * Sections 7, 8, and 9
 */

export type TargetRankLabel =
  | "Maintain Top 3"
  | "Top 3"
  | "Top 5"
  | "Top 10"
  | "Top 15"
  | "Top 20"
  | "Top 30"
  | "Top 50"
  | "Top 70"
  | "Top 100"
  | "N/A";

export type RankingBucket =
  | "1-3"
  | "4-5"
  | "6-10"
  | "11-20"
  | "21-50"
  | "51-100"
  | "Not ranking";

export type KeywordIntent =
  | "Branded"
  | "Non-Branded"
  | "Navigational"
  | "Login / Account"
  | "Informational"
  | "Commercial Investigation"
  | "Transactional"
  | "Support";

export type CtrModelMode = "all_serps" | "with_ai_overview";

export type ProjectionPeriodUnit = "Monthly" | "Quarterly";

export interface KeywordTargetRule {
  minVolume: number;
  maxVolume: number | null; // null = infinity
  minRank: number | null; // null => "Not ranking" / null / >100
  maxRank: number | null;
  targetLabel: TargetRankLabel;
  targetRankMidpoint: number | null;
}

/**
 * Section 7.2 Default Target Label Rule Table (boundary-inclusive).
 */
export const DEFAULT_KEYWORD_TARGET_RULES: KeywordTargetRule[] = [
  // Volume <= 1000
  { minVolume: 0, maxVolume: 1000, minRank: 1, maxRank: 3, targetLabel: "Maintain Top 3", targetRankMidpoint: 2 },
  { minVolume: 0, maxVolume: 1000, minRank: 4, maxRank: 10, targetLabel: "Top 3", targetRankMidpoint: 2.5 },
  { minVolume: 0, maxVolume: 1000, minRank: 11, maxRank: 20, targetLabel: "Top 5", targetRankMidpoint: 4.5 },
  { minVolume: 0, maxVolume: 1000, minRank: 21, maxRank: 50, targetLabel: "Top 10", targetRankMidpoint: 8 },
  { minVolume: 0, maxVolume: 1000, minRank: 51, maxRank: 100, targetLabel: "Top 20", targetRankMidpoint: 15 },
  { minVolume: 0, maxVolume: 1000, minRank: null, maxRank: null, targetLabel: "Top 30", targetRankMidpoint: 25 },

  // Volume 1001 - 10000
  { minVolume: 1001, maxVolume: 10000, minRank: 1, maxRank: 3, targetLabel: "Maintain Top 3", targetRankMidpoint: 2 },
  { minVolume: 1001, maxVolume: 10000, minRank: 4, maxRank: 10, targetLabel: "Top 5", targetRankMidpoint: 4.5 },
  { minVolume: 1001, maxVolume: 10000, minRank: 11, maxRank: 20, targetLabel: "Top 10", targetRankMidpoint: 8 },
  { minVolume: 1001, maxVolume: 10000, minRank: 21, maxRank: 50, targetLabel: "Top 15", targetRankMidpoint: 13 },
  { minVolume: 1001, maxVolume: 10000, minRank: 51, maxRank: 100, targetLabel: "Top 30", targetRankMidpoint: 25 },
  { minVolume: 1001, maxVolume: 10000, minRank: null, maxRank: null, targetLabel: "Top 50", targetRankMidpoint: 40 },

  // Volume > 10000
  { minVolume: 10001, maxVolume: null, minRank: 1, maxRank: 3, targetLabel: "Maintain Top 3", targetRankMidpoint: 2 },
  { minVolume: 10001, maxVolume: null, minRank: 4, maxRank: 10, targetLabel: "Top 5", targetRankMidpoint: 4.5 },
  { minVolume: 10001, maxVolume: null, minRank: 11, maxRank: 20, targetLabel: "Top 10", targetRankMidpoint: 8 },
  { minVolume: 10001, maxVolume: null, minRank: 21, maxRank: 50, targetLabel: "Top 20", targetRankMidpoint: 15 },
  { minVolume: 10001, maxVolume: null, minRank: 51, maxRank: 100, targetLabel: "Top 50", targetRankMidpoint: 40 },
  { minVolume: 10001, maxVolume: null, minRank: null, maxRank: null, targetLabel: "Top 70", targetRankMidpoint: 60 },
];

/**
 * Section 8.1 Supplied CTR Curves (Positions 1–10 only).
 * Values are percentages (e.g. 20.02 = 20.02% CTR).
 * Positions 11–100 are intentionally null (unavailable unless a custom client curve is supplied).
 */
export const SUPPLIED_CTR_CURVES: Record<CtrModelMode, readonly number[]> = {
  all_serps: [20.02, 10.36, 3.89, 1.71, 1.08, 0.73, 0.46, 0.47, 0.54, 0.58],
  with_ai_overview: [9.69, 3.69, 1.70, 1.27, 1.02, 0.55, 0.35, 0.34, 0.47, 0.43],
};

export interface AuthorityProjectionTier {
  minScore: number;
  maxScore: number;
  expectedGainMin: number;
  expectedGainMax: number;
  expectedGainLabel: string;
  timeframeLabel: string;
  estimatedMonthsMin: number;
}

/**
 * Section 9 DA & DR Independent Projection Table
 */
export const AUTHORITY_PROJECTION_TABLE: AuthorityProjectionTier[] = [
  { minScore: 0, maxScore: 20, expectedGainMin: 2, expectedGainMax: 3, expectedGainLabel: "+2 / +3", timeframeLabel: "1 month", estimatedMonthsMin: 1 },
  { minScore: 21, maxScore: 40, expectedGainMin: 1, expectedGainMax: 2, expectedGainLabel: "+1 / +2", timeframeLabel: "1 month", estimatedMonthsMin: 1 },
  { minScore: 41, maxScore: 60, expectedGainMin: 1, expectedGainMax: 1, expectedGainLabel: "+1 / +1", timeframeLabel: "1 month", estimatedMonthsMin: 1 },
  { minScore: 61, maxScore: 80, expectedGainMin: 1, expectedGainMax: 1, expectedGainLabel: "+1 / +1", timeframeLabel: "1.5 months", estimatedMonthsMin: 1.5 },
  { minScore: 81, maxScore: 90, expectedGainMin: 1, expectedGainMax: 1, expectedGainLabel: "+1 / +1", timeframeLabel: "2 months", estimatedMonthsMin: 2 },
  { minScore: 91, maxScore: 100, expectedGainMin: 1, expectedGainMax: 1, expectedGainLabel: "+1 / +1", timeframeLabel: "3+ months", estimatedMonthsMin: 3 },
];

export type RawRankInput = number | string | null | undefined;

export function parseRank(raw: RawRankInput): {
  numericRank: number | null;
  statusTag: "ranked" | "not_in_top_100" | "na" | "blank";
} {
  if (raw === null || raw === undefined) {
    return { numericRank: null, statusTag: "blank" };
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return { numericRank: null, statusTag: "na" };
    if (raw > 100) return { numericRank: null, statusTag: "not_in_top_100" };
    return { numericRank: Math.round(raw), statusTag: "ranked" };
  }
  const s = raw.trim();
  if (!s) return { numericRank: null, statusTag: "blank" };
  const lower = s.toLowerCase();
  if (lower === "n/a" || lower === "na" || lower === "-") {
    return { numericRank: null, statusTag: "na" };
  }
  if (lower.includes("not in") || lower.includes(">100") || lower.includes("not ranking")) {
    return { numericRank: null, statusTag: "not_in_top_100" };
  }
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return { numericRank: null, statusTag: "na" };
  if (n > 100) return { numericRank: null, statusTag: "not_in_top_100" };
  return { numericRank: Math.round(n), statusTag: "ranked" };
}

export function classifyRankingBucket(raw: RawRankInput): RankingBucket | "N/A" | "Blank" {
  const { numericRank, statusTag } = parseRank(raw);
  if (statusTag === "na") return "N/A";
  if (statusTag === "blank") return "Blank";
  if (statusTag === "not_in_top_100" || numericRank === null) return "Not ranking";
  if (numericRank <= 3) return "1-3";
  if (numericRank <= 5) return "4-5";
  if (numericRank <= 10) return "6-10";
  if (numericRank <= 20) return "11-20";
  if (numericRank <= 50) return "21-50";
  return "51-100";
}

export function getCtrForPosition(
  position: number | null,
  mode: CtrModelMode,
  customExtendedCtrPct?: Record<number, number>
): number | null {
  if (position === null || !Number.isFinite(position)) return null;
  const pos = Math.round(position);
  if (pos >= 1 && pos <= 10) {
    return SUPPLIED_CTR_CURVES[mode][pos - 1] ?? null;
  }
  if (customExtendedCtrPct && typeof customExtendedCtrPct[pos] === "number") {
    return customExtendedCtrPct[pos];
  }
  return null; // Positions 11–100 unavailable unless custom curve is supplied
}

export function computeTargetRule(
  searchVolume: number | null,
  rawRank: RawRankInput,
  rules: KeywordTargetRule[] = DEFAULT_KEYWORD_TARGET_RULES
): KeywordTargetRule | null {
  if (searchVolume === null || !Number.isFinite(searchVolume) || searchVolume < 0) {
    return null;
  }
  const { numericRank, statusTag } = parseRank(rawRank);
  if (statusTag === "na" || statusTag === "blank") {
    return null;
  }
  for (const rule of rules) {
    const volOk =
      searchVolume >= rule.minVolume &&
      (rule.maxVolume === null || searchVolume <= rule.maxVolume);
    if (!volOk) continue;

    if (numericRank === null) {
      if (rule.minRank === null && rule.maxRank === null) return rule;
    } else if (
      rule.minRank !== null &&
      rule.maxRank !== null &&
      numericRank >= rule.minRank &&
      numericRank <= rule.maxRank
    ) {
      return rule;
    }
  }
  return null;
}

export interface KeywordProjectionInput {
  keyword: string;
  pageType?: "Pillar" | "Blog" | "Category" | "Other";
  searchVolume: number | null;
  currentRank: RawRankInput;
  brandTerms?: string[];
  hasAiOverview?: boolean;
  historicalClicks?: number[];
  excludedFromBaseline?: boolean;
}

export interface KeywordProjectionRow {
  keyword: string;
  pageType: "Pillar" | "Blog" | "Category" | "Other";
  searchVolume: number | null;
  currentRank: number | null;
  rankStatus: "ranked" | "not_in_top_100" | "na" | "blank";
  bucket: RankingBucket | "N/A" | "Blank";
  targetLabel: TargetRankLabel;
  intent: KeywordIntent;
  isBranded: boolean;
  ctrMode: CtrModelMode;
  periods: {
    periodIndex: 1 | 2 | 3 | 4;
    projectedRank: number | null;
    ctrPct: number | null;
    projectedTraffic: number | null;
  }[];
  isOutlier: boolean;
  outlierReason?: string;
  excludedFromBaseline: boolean;
}

export function classifyKeywordIntent(
  keyword: string,
  brandTerms: string[] = []
): { intent: KeywordIntent; isBranded: boolean } {
  const lower = keyword.toLowerCase();
  const isBranded = brandTerms.some(
    (b) => b.trim().length > 1 && lower.includes(b.trim().toLowerCase())
  );

  if (/\b(login|sign in|signin|portal|account|dashboard)\b/.test(lower)) {
    return { intent: "Login / Account", isBranded };
  }
  if (/\b(support|help|contact|customer care|helpline|refund)\b/.test(lower)) {
    return { intent: "Support", isBranded };
  }
  if (isBranded) {
    return { intent: "Branded", isBranded: true };
  }
  if (/\b(buy|price|cost|pricing|book|booking|order|discount|near me|for sale)\b/.test(lower)) {
    return { intent: "Transactional", isBranded: false };
  }
  if (/\b(best|top|vs|compare|review|reviews|alternative|alternatives)\b/.test(lower)) {
    return { intent: "Commercial Investigation", isBranded: false };
  }
  if (/\b(how|what|why|when|guide|tips|checklist|meaning|examples)\b/.test(lower)) {
    return { intent: "Informational", isBranded: false };
  }
  return { intent: "Non-Branded", isBranded: false };
}

export function detectTrafficOutlier(series?: number[]): {
  isOutlier: boolean;
  reason?: string;
} {
  if (!series || series.length < 4) return { isOutlier: false };
  const latest = series[series.length - 1];
  const prev = series.slice(0, -1);
  const mean = prev.reduce((s, n) => s + n, 0) / prev.length;
  const variance = prev.reduce((s, n) => s + (n - mean) ** 2, 0) / prev.length;
  const std = Math.sqrt(variance);
  if (mean > 20 && latest > mean * 3 && latest - mean > std * 2.5) {
    return {
      isOutlier: true,
      reason: `Latest clicks (${latest}) > 3x historical baseline mean (${Math.round(mean)}).`,
    };
  }
  return { isOutlier: false };
}

export function buildKeywordProjection(
  input: KeywordProjectionInput,
  periodUnit: ProjectionPeriodUnit = "Monthly"
): KeywordProjectionRow {
  const parsed = parseRank(input.currentRank);
  const bucket = classifyRankingBucket(input.currentRank);
  const { intent, isBranded } = classifyKeywordIntent(
    input.keyword,
    input.brandTerms
  );
  const ctrMode: CtrModelMode = input.hasAiOverview ? "with_ai_overview" : "all_serps";
  const matchedRule = computeTargetRule(input.searchVolume, input.currentRank);
  const outlier = detectTrafficOutlier(input.historicalClicks);

  const startRank =
    parsed.numericRank ?? (parsed.statusTag === "not_in_top_100" ? 101 : null);
  const endRank = matchedRule?.targetRankMidpoint ?? null;

  const periods: KeywordProjectionRow["periods"] = ([1, 2, 3, 4] as const).map(
    (idx) => {
      if (startRank === null || endRank === null || input.searchVolume === null) {
        return {
          periodIndex: idx,
          projectedRank: null,
          ctrPct: null,
          projectedTraffic: null,
        };
      }
      // Smooth progression across 4 periods toward target rank midpoint
      const factor = idx / 4;
      const interpolated = Math.max(
        1,
        Math.round(startRank + (endRank - startRank) * factor)
      );
      const projectedRank = interpolated > 100 ? null : interpolated;
      const ctrPct = getCtrForPosition(projectedRank, ctrMode);
      const projectedTraffic =
        ctrPct !== null && input.searchVolume > 0
          ? Math.round((input.searchVolume * ctrPct) / 100)
          : null;
      return {
        periodIndex: idx,
        projectedRank,
        ctrPct,
        projectedTraffic,
      };
    }
  );

  // Unit label intentionally preserved on caller report headers (`periodUnit`)
  void periodUnit;

  return {
    keyword: input.keyword,
    pageType: input.pageType ?? "Other",
    searchVolume: input.searchVolume,
    currentRank: parsed.numericRank,
    rankStatus: parsed.statusTag,
    bucket,
    targetLabel: matchedRule?.targetLabel ?? "N/A",
    intent,
    isBranded,
    ctrMode,
    periods,
    isOutlier: outlier.isOutlier,
    outlierReason: outlier.reason,
    excludedFromBaseline: Boolean(input.excludedFromBaseline),
  };
}

export function projectAuthorityMetric(
  metricName: "DA" | "DR",
  currentScore: number | null
): {
  metric: "DA" | "DR";
  currentScore: number | null;
  tierLabel: string;
  expectedGain: string;
  timeframeLabel: string;
  projectedNextRange: string;
} {
  if (currentScore === null || !Number.isFinite(currentScore) || currentScore < 0) {
    return {
      metric: metricName,
      currentScore: null,
      tierLabel: "Insufficient Data",
      expectedGain: "N/A",
      timeframeLabel: "N/A",
      projectedNextRange: "N/A",
    };
  }
  const clamped = Math.max(0, Math.min(100, Math.round(currentScore)));
  const tier =
    AUTHORITY_PROJECTION_TABLE.find(
      (t) => clamped >= t.minScore && clamped <= t.maxScore
    ) ?? AUTHORITY_PROJECTION_TABLE[0];

  const nextMin = Math.min(100, clamped + tier.expectedGainMin);
  const nextMax = Math.min(100, clamped + tier.expectedGainMax);
  return {
    metric: metricName,
    currentScore: clamped,
    tierLabel: `${tier.minScore}-${tier.maxScore}`,
    expectedGain: tier.expectedGainLabel,
    timeframeLabel: tier.timeframeLabel,
    projectedNextRange: nextMin === nextMax ? `${nextMin}` : `${nextMin}-${nextMax}`,
  };
}

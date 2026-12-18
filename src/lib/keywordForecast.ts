/**
 * Blueprint v1.1 SEO Keyword Projection, Exact Excel Target Formula,
 * CTR Methodology, Intent/Outlier Normalization & Independent DA/DR Forecasting
 */

export type TargetRankLabel =
  | "Maintain Top 3"
  | "Top 3"
  | "Top 5"
  | "Maintain Top 5"
  | "Top 10"
  | "Maintain Top 10"
  | "Top 15"
  | "Top 20"
  | "Maintain Top 20"
  | "Top 30"
  | "Maintain Top 30"
  | "Top 50"
  | "Maintain Top 50"
  | "Top 70"
  | "Top 100"
  | "Maintain Top 100"
  | "N/A";

export type RankingBucket =
  | "1-3"
  | "4-5"
  | "6-10"
  | "11-20"
  | "Not in Top 20";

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
  minRank: number | null; // null => "N/A" / "NA" / "Not in Top 100" / >100
  maxRank: number | null;
  targetLabel: TargetRankLabel;
  targetRankMidpoint: number | null;
}

function makeBracketRules(
  minVolume: number,
  maxVolume: number | null,
  labels: {
    r1_3: TargetRankLabel;
    r4_5: TargetRankLabel;
    r6_10: TargetRankLabel;
    r11_20: TargetRankLabel;
    r21_30: TargetRankLabel;
    r31_50: TargetRankLabel;
    r51_100: TargetRankLabel;
    unranked: TargetRankLabel;
  }
): KeywordTargetRule[] {
  const midpoint = (label: TargetRankLabel): number | null => {
    switch (label) {
      case "Maintain Top 3":
        return 2;
      case "Top 3":
        return 2.5;
      case "Top 5":
      case "Maintain Top 5":
        return 4.5;
      case "Top 10":
      case "Maintain Top 10":
        return 8;
      case "Top 15":
        return 13;
      case "Top 20":
      case "Maintain Top 20":
        return 16;
      case "Top 30":
      case "Maintain Top 30":
        return 25;
      case "Top 50":
      case "Maintain Top 50":
        return 40;
      case "Top 70":
        return 60;
      case "Top 100":
      case "Maintain Top 100":
        return 80;
      case "N/A":
        return null;
    }
  };

  return [
    { minVolume, maxVolume, minRank: 1, maxRank: 3, targetLabel: labels.r1_3, targetRankMidpoint: midpoint(labels.r1_3) },
    { minVolume, maxVolume, minRank: 4, maxRank: 5, targetLabel: labels.r4_5, targetRankMidpoint: midpoint(labels.r4_5) },
    { minVolume, maxVolume, minRank: 6, maxRank: 10, targetLabel: labels.r6_10, targetRankMidpoint: midpoint(labels.r6_10) },
    { minVolume, maxVolume, minRank: 11, maxRank: 20, targetLabel: labels.r11_20, targetRankMidpoint: midpoint(labels.r11_20) },
    { minVolume, maxVolume, minRank: 21, maxRank: 30, targetLabel: labels.r21_30, targetRankMidpoint: midpoint(labels.r21_30) },
    { minVolume, maxVolume, minRank: 31, maxRank: 50, targetLabel: labels.r31_50, targetRankMidpoint: midpoint(labels.r31_50) },
    { minVolume, maxVolume, minRank: 51, maxRank: 100, targetLabel: labels.r51_100, targetRankMidpoint: midpoint(labels.r51_100) },
    { minVolume, maxVolume, minRank: null, maxRank: null, targetLabel: labels.unranked, targetRankMidpoint: midpoint(labels.unranked) },
  ];
}

/**
 * Exact 8-Bracket Excel Target Rank Formula (`=IF(AND(B5=0), ...)` through `10001..50000`).
 * Volumes > 50,000 are handled separately by abnormal S/V normalization.
 */
export const DEFAULT_KEYWORD_TARGET_RULES: KeywordTargetRule[] = [
  // B5 = 0 & 0 < B5 < 101 (0–100)
  ...makeBracketRules(0, 100, {
    r1_3: "Maintain Top 3",
    r4_5: "Top 3",
    r6_10: "Top 3",
    r11_20: "Top 10",
    r21_30: "Top 15",
    r31_50: "Top 15",
    r51_100: "Top 50",
    unranked: "Top 50",
  }),
  // 100 < B5 < 501 (101–500)
  ...makeBracketRules(101, 500, {
    r1_3: "Maintain Top 3",
    r4_5: "Top 3",
    r6_10: "Top 3",
    r11_20: "Top 10",
    r21_30: "Top 15",
    r31_50: "Top 20",
    r51_100: "Top 50",
    unranked: "Top 70",
  }),
  // 500 < B5 < 1001 (501–1000)
  ...makeBracketRules(501, 1000, {
    r1_3: "Maintain Top 3",
    r4_5: "Top 3",
    r6_10: "Top 3",
    r11_20: "Top 10",
    r21_30: "Top 20",
    r31_50: "Top 30",
    r51_100: "Top 50",
    unranked: "Top 70",
  }),
  // 1000 < B5 < 2001 (1001–2000)
  ...makeBracketRules(1001, 2000, {
    r1_3: "Maintain Top 3",
    r4_5: "Top 3",
    r6_10: "Top 5",
    r11_20: "Maintain Top 20",
    r21_30: "Top 20",
    r31_50: "Top 20",
    r51_100: "Top 50",
    unranked: "Top 100",
  }),
  // 2000 < B5 < 5001 (2001–5000)
  ...makeBracketRules(2001, 5000, {
    r1_3: "Maintain Top 3",
    r4_5: "Top 3",
    r6_10: "Top 5",
    r11_20: "Maintain Top 20",
    r21_30: "Maintain Top 30",
    r31_50: "Top 30",
    r51_100: "Top 50",
    unranked: "Top 100",
  }),
  // 5000 < B5 < 10001 (5001–10000)
  ...makeBracketRules(5001, 10000, {
    r1_3: "Maintain Top 3",
    r4_5: "Maintain Top 5",
    r6_10: "Maintain Top 10",
    r11_20: "Maintain Top 20",
    r21_30: "Maintain Top 30",
    r31_50: "Maintain Top 50",
    r51_100: "Maintain Top 100",
    unranked: "Top 100",
  }),
  // 10000 < B5 < 50001 (10001–50000)
  ...makeBracketRules(10001, 50000, {
    r1_3: "Maintain Top 3",
    r4_5: "Maintain Top 5",
    r6_10: "Maintain Top 10",
    r11_20: "Maintain Top 20",
    r21_30: "Maintain Top 30",
    r31_50: "Maintain Top 50",
    r51_100: "Maintain Top 100",
    unranked: "N/A",
  }),
  // Fallback for abnormal high search volume (> 50,000)
  ...makeBracketRules(50001, null, {
    r1_3: "Maintain Top 3",
    r4_5: "Maintain Top 5",
    r6_10: "Maintain Top 10",
    r11_20: "Maintain Top 20",
    r21_30: "Maintain Top 30",
    r31_50: "Maintain Top 50",
    r51_100: "Maintain Top 100",
    unranked: "N/A",
  }),
];

/**
 * Exact Supplied CTR Curves (Positions 1–10 only).
 * Values are percentages (e.g. 20.02 = 20.02% CTR).
 * Positions 11–100 return null unless a custom extended client curve is supplied.
 */
export const SUPPLIED_CTR_CURVES: Record<CtrModelMode, readonly number[]> = {
  all_serps: [20.02, 10.36, 3.89, 1.71, 1.08, 0.73, 0.46, 0.47, 0.54, 0.58],
  with_ai_overview: [9.69, 3.69, 1.70, 1.27, 1.02, 0.55, 0.35, 0.34, 0.47, 0.43],
};

export interface AuthorityProjectionTier {
  bucketName: string;
  minScore: number;
  maxScore: number;
  expectedGainMin: number; // DA expected gain (+2 / +1)
  expectedGainMax: number; // DR expected gain (+3 / +2 / +1)
  daGain: number;
  drGain: number;
  expectedGainLabel: string;
  timeframeLabel: string;
  estimatedMonthsMin: number;
  guidance: string;
}

/**
 * DA & DR Independent Growth Projection Benchmarks
 */
export const AUTHORITY_PROJECTION_TABLE: AuthorityProjectionTier[] = [
  {
    bucketName: "Bucket 1: 0–20",
    minScore: 0,
    maxScore: 20,
    expectedGainMin: 2,
    expectedGainMax: 3,
    daGain: 2,
    drGain: 3,
    expectedGainLabel: "+2 / +3",
    timeframeLabel: "1 month",
    estimatedMonthsMin: 1,
    guidance: "Prioritise relevant directories, business listings, niche citations, guest posts & contextual backlinks to build foundation.",
  },
  {
    bucketName: "Bucket 2: 21–40",
    minScore: 21,
    maxScore: 40,
    expectedGainMin: 1,
    expectedGainMax: 2,
    daGain: 1,
    drGain: 2,
    expectedGainLabel: "+1 / +2",
    timeframeLabel: "1 month",
    estimatedMonthsMin: 1,
    guidance: "Build links from relevant industry websites and established domains; focus on backlink quality, relevance & RD diversity.",
  },
  {
    bucketName: "Bucket 3: 41–60",
    minScore: 41,
    maxScore: 60,
    expectedGainMin: 1,
    expectedGainMax: 1,
    daGain: 1,
    drGain: 1,
    expectedGainLabel: "+1 / +1",
    timeframeLabel: "1 month",
    estimatedMonthsMin: 1,
    guidance: "Focus on high-authority referring domains, digital PR, editorial mentions and relevant contextual links.",
  },
  {
    bucketName: "Bucket 4: 61–80",
    minScore: 61,
    maxScore: 80,
    expectedGainMin: 1,
    expectedGainMax: 1,
    daGain: 1,
    drGain: 1,
    expectedGainLabel: "+1 / +1",
    timeframeLabel: "1.5 months",
    estimatedMonthsMin: 1.5,
    guidance: "Focus on authoritative publications, strong editorial backlinks, digital PR and high-quality industry mentions.",
  },
  {
    bucketName: "Bucket 5: 81–90",
    minScore: 81,
    maxScore: 90,
    expectedGainMin: 1,
    expectedGainMax: 1,
    daGain: 1,
    drGain: 1,
    expectedGainLabel: "+1 / +1",
    timeframeLabel: "2 months",
    estimatedMonthsMin: 2,
    guidance: "Prioritise quality over quantity; acquire links from highly authoritative and trusted websites.",
  },
  {
    bucketName: "Bucket 6: 91–100",
    minScore: 91,
    maxScore: 100,
    expectedGainMin: 1,
    expectedGainMax: 1,
    daGain: 1,
    drGain: 1,
    expectedGainLabel: "+1 / +1",
    timeframeLabel: "3 months or more",
    estimatedMonthsMin: 3,
    guidance: "Focus on exceptional editorial backlinks, top-tier publications and sustained brand authority.",
  },
];

export type RawRankInput = number | string | null | undefined;

export function parseRank(raw: RawRankInput): {
  numericRank: number | null;
  statusTag: "ranked" | "not_in_top_20" | "na" | "blank";
} {
  if (raw === null || raw === undefined) {
    return { numericRank: null, statusTag: "blank" };
  }
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return { numericRank: null, statusTag: "na" };
    if (raw > 100) return { numericRank: null, statusTag: "not_in_top_20" };
    return { numericRank: Math.round(raw), statusTag: "ranked" };
  }
  const s = raw.trim();
  if (!s) return { numericRank: null, statusTag: "blank" };
  const lower = s.toLowerCase();
  if (lower === "n/a" || lower === "na" || lower === "-") {
    return { numericRank: null, statusTag: "na" };
  }
  if (
    lower.includes("not in") ||
    lower.includes(">100") ||
    lower.includes(">20") ||
    lower.includes("not ranking")
  ) {
    return { numericRank: null, statusTag: "not_in_top_20" };
  }
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return { numericRank: null, statusTag: "na" };
  if (n > 100) return { numericRank: null, statusTag: "not_in_top_20" };
  return { numericRank: Math.round(n), statusTag: "ranked" };
}

export function classifyRankingBucket(raw: RawRankInput): RankingBucket | "N/A" | "Blank" {
  const { numericRank, statusTag } = parseRank(raw);
  if (statusTag === "na") return "N/A";
  if (statusTag === "blank") return "Blank";
  if (statusTag === "not_in_top_20" || numericRank === null || numericRank > 20) {
    return "Not in Top 20";
  }
  if (numericRank <= 3) return "1-3";
  if (numericRank <= 5) return "4-5";
  if (numericRank <= 10) return "6-10";
  return "11-20";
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
  return null;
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
  if (statusTag === "blank") {
    return null;
  }
  for (const rule of rules) {
    const volOk =
      searchVolume >= rule.minVolume &&
      (rule.maxVolume === null || searchVolume <= rule.maxVolume);
    if (!volOk) continue;

    if (statusTag === "na" || statusTag === "not_in_top_20" || numericRank === null) {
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

export type KeywordNormalizationFlag =
  | "Normal"
  | "Abnormal High S/V (>50k)"
  | "Navigational / Login Normalized"
  | "Branded Excluded";

export interface KeywordProjectionRow {
  keyword: string;
  pageType: "Pillar" | "Blog" | "Category" | "Other";
  searchVolume: number | null;
  normalizedSearchVolume: number | null;
  currentRank: number | null;
  rawNumericRank: number | null;
  rankStatus: "ranked" | "not_in_top_20" | "na" | "blank";
  bucket: RankingBucket | "N/A" | "Blank";
  targetLabel: TargetRankLabel;
  intent: KeywordIntent;
  isBranded: boolean;
  ctrMode: CtrModelMode;
  normalizationFlag: KeywordNormalizationFlag;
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

  if (/\b(login|log in|sign in|signin|portal|account|dashboard|my account|otp)\b/.test(lower)) {
    return { intent: "Login / Account", isBranded };
  }
  if (/\b(support|help|contact|customer care|helpline|refund)\b/.test(lower)) {
    return { intent: "Support", isBranded };
  }
  if (/\b(official site|website|homepage|app download|near me location|store locator|youtube|instagram|wikipedia|amazon|flipkart)\b/.test(lower)) {
    return { intent: "Navigational", isBranded };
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

  // Normalize abnormal search volumes (> 50k) and navigational / login / branded queries
  let normalizationFlag: KeywordNormalizationFlag = "Normal";
  let normalizedSearchVolume = input.searchVolume;
  let autoExcluded = Boolean(input.excludedFromBaseline);

  if (isBranded) {
    normalizationFlag = "Branded Excluded";
    normalizedSearchVolume = 0;
    autoExcluded = true;
  } else if (
    intent === "Login / Account" ||
    intent === "Navigational" ||
    intent === "Support"
  ) {
    normalizationFlag = "Navigational / Login Normalized";
    // Dampen click weight cleanly so portal/login/known-site terms don't inflate SEO traffic
    normalizedSearchVolume =
      input.searchVolume !== null ? Math.round(input.searchVolume * 0.1) : null;
    autoExcluded = true;
  } else if (input.searchVolume !== null && input.searchVolume > 50000) {
    normalizationFlag = "Abnormal High S/V (>50k)";
    normalizedSearchVolume = 50000;
  }

  const startRank =
    parsed.numericRank ?? (parsed.statusTag === "not_in_top_20" ? 21 : null);
  const endRank = matchedRule?.targetRankMidpoint ?? null;

  const periods: KeywordProjectionRow["periods"] = ([1, 2, 3, 4] as const).map(
    (idx) => {
      if (startRank === null || endRank === null || normalizedSearchVolume === null) {
        return {
          periodIndex: idx,
          projectedRank: null,
          ctrPct: null,
          projectedTraffic: null,
        };
      }
      // If Target Rule says "Maintain ...", preserve current rank when already inside or near target
      const isMaintain = matchedRule?.targetLabel.startsWith("Maintain") ?? false;
      const effectiveEndRank = isMaintain ? Math.min(startRank, endRank) : endRank;
      const factor = periodUnit === "Quarterly" ? Math.min(1, idx * 0.25) : idx / 4;
      const interpolated = Math.max(
        1,
        Math.round(startRank + (effectiveEndRank - startRank) * factor)
      );
      // Count projections only between 1 and 20; anything > 20 counts as Not in Top 20
      const projectedRank = interpolated > 20 ? null : interpolated;
      const ctrPct = getCtrForPosition(projectedRank, ctrMode);
      const projectedTraffic =
        ctrPct !== null && normalizedSearchVolume > 0
          ? Math.round((normalizedSearchVolume * ctrPct) / 100)
          : 0;
      return {
        periodIndex: idx,
        projectedRank,
        ctrPct,
        projectedTraffic,
      };
    }
  );

  // Only ranks 1..20 are counted individually; >20 are counted as Not in Top 20
  const countedCurrentRank =
    parsed.numericRank !== null && parsed.numericRank <= 20 ? parsed.numericRank : null;
  const rankStatus: KeywordProjectionRow["rankStatus"] =
    parsed.numericRank !== null && parsed.numericRank > 20
      ? "not_in_top_20"
      : parsed.statusTag;

  return {
    keyword: input.keyword,
    pageType: input.pageType ?? "Other",
    searchVolume: input.searchVolume,
    normalizedSearchVolume,
    currentRank: countedCurrentRank,
    rawNumericRank: parsed.numericRank,
    rankStatus,
    bucket,
    targetLabel: matchedRule?.targetLabel ?? "N/A",
    intent,
    isBranded,
    ctrMode,
    normalizationFlag,
    periods,
    isOutlier: outlier.isOutlier || normalizationFlag !== "Normal",
    outlierReason: outlier.reason,
    excludedFromBaseline: autoExcluded,
  };
}

export function projectAuthorityMetric(
  metricName: "DA" | "DR",
  currentScore: number | null
): {
  metric: "DA" | "DR";
  currentScore: number | null;
  tierLabel: string;
  bucketName: string;
  expectedGain: string;
  independentGain: number | null;
  timeframeLabel: string;
  projectedNextRange: string;
  projectedNextScore: number | null;
  guidance: string;
} {
  if (currentScore === null || !Number.isFinite(currentScore) || currentScore < 0) {
    return {
      metric: metricName,
      currentScore: null,
      tierLabel: "Insufficient Data",
      bucketName: "N/A",
      expectedGain: "N/A",
      independentGain: null,
      timeframeLabel: "N/A",
      projectedNextRange: "N/A",
      projectedNextScore: null,
      guidance: "Connect Moz DA / Ahrefs DR snapshot to evaluate independent authority tier.",
    };
  }
  const clamped = Math.max(0, Math.min(100, Math.round(currentScore)));
  const tier =
    AUTHORITY_PROJECTION_TABLE.find(
      (t) => clamped >= t.minScore && clamped <= t.maxScore
    ) ?? AUTHORITY_PROJECTION_TABLE[0];

  const independentGain = metricName === "DA" ? tier.daGain : tier.drGain;
  const projectedNextScore = Math.min(100, clamped + independentGain);

  return {
    metric: metricName,
    currentScore: clamped,
    tierLabel: `${tier.minScore}-${tier.maxScore}`,
    bucketName: tier.bucketName,
    expectedGain: tier.expectedGainLabel,
    independentGain,
    timeframeLabel: tier.timeframeLabel,
    projectedNextRange: `${projectedNextScore}`,
    projectedNextScore,
    guidance: tier.guidance,
  };
}

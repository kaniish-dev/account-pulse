import { describe, expect, it } from "vitest";
import { CLIENTS } from "@/lib/data/seed";
import {
  buildAiOverviewsKeywordProjection,
  buildAiVisibilityProjection,
  buildDadrProjection,
  buildKeywordRankingOverview,
  buildLlmReferralProjection,
  buildNonBrandedClicksForecast,
  filterQueriesByBrandRegex,
  normalizeLlmPlatformName,
} from "./forecastSystem";

describe("Multi-dimensional Self-Correcting Forecasting System", () => {
  it("excludes branded queries via configurable SAP regex and flags invalid regex safely", () => {
    const reports = [
      {
        id: "r1",
        clientId: "abcoffee",
        cadence: "WOW" as const,
        currentPeriodLabel: "W2",
        previousPeriodLabel: "W1",
        kpis: [],
        queries: [
          { query: "ab coffee near me", isBranded: true, currClicks: 400, prevClicks: 350, currImpressions: 1200, prevImpressions: 1000, currPosition: 1.2, prevPosition: 1.4, clicksDiff: 50, impressionsDiff: 200, positionDiff: -0.2 },
          { query: "specialty coffee beans india", isBranded: false, currClicks: 600, prevClicks: 500, currImpressions: 3000, prevImpressions: 2500, currPosition: 3.5, prevPosition: 4.1, clicksDiff: 100, impressionsDiff: 500, positionDiff: -0.6 },
        ],
        pages: [],
        genAiRows: [],
        whatsWorking: [],
        worthWatching: [],
        topDips: [],
        topWins: [],
        createdAt: "2026-12-18T00:00:00Z",
      },
    ];

    const validRes = filterQueriesByBrandRegex(reports, {
      pattern: "\\b(ab\\s*coffee|abcoffee)\\b",
      version: "v1.2",
      updatedAt: "2026-12-10",
      source: "SAP",
    });
    expect(validRes.regexValid).toBe(true);
    expect(validRes.queriesExcluded).toBe(1);
    expect(validRes.queriesRetained).toBe(1);
    expect(validRes.excludedBrandedClicks).toBe(400);
    expect(validRes.retainedNonBrandedClicks).toBe(600);
    expect(validRes.nonBrandedSharePct).toBe(60);

    const badRes = filterQueriesByBrandRegex(reports, {
      pattern: "(unclosed[",
      version: "v1.3",
      updatedAt: "2026-12-18",
      source: "SAP",
    });
    expect(badRes.regexValid).toBe(false);
    expect(badRes.error).toBeDefined();
  });

  it("builds 6-month Conservative / Expected / Optimistic non-branded scenarios", () => {
    const ab = CLIENTS.find((c) => c.id === "abcoffee")!;
    const model = buildNonBrandedClicksForecast(ab, []);
    expect(model.sixMonthScenarios).toHaveLength(6);
    for (const s of model.sixMonthScenarios) {
      expect(s.conservative).toBeLessThanOrEqual(s.expected);
      expect(s.expected).toBeLessThanOrEqual(s.optimistic);
    }
    expect(model.currentNonBrandedClicks + model.currentBrandedDiagnostic).toBe(
      ab.history.at(-1)!.clicks
    );
  });

  it("models all 4 Radar 37 metrics independently and handles missing baselines honestly", () => {
    const missing = buildAiVisibilityProjection("2027-01", null, null);
    expect(missing.hasBaseline).toBe(false);
    expect(missing.metrics).toHaveLength(4);
    expect(missing.metrics.every((m) => m.projections6m.length === 0)).toBe(true);

    const present = buildAiVisibilityProjection(
      "2027-01",
      {
        clientId: "abcoffee",
        capturedAt: "2026-12-18",
        aiVisibilityPct: 38,
        promptsTracking: 50,
        promptsCiting: 14,
        promptsMentioning: 22,
        visibilityScore: 44,
        brandMentions: 85,
        websiteCitations: 32,
        uniqueCitedPages: 9,
        shareOfVoicePct: 18,
        sourceLabel: "Radar 37 MCP",
      },
      null
    );
    expect(present.hasBaseline).toBe(true);
    expect(present.metrics.every((m) => m.projections6m.length === 6)).toBe(true);
    expect(present.radarKpis9).toHaveLength(9);
  });

  it("tracks AIO keyword presence, normalizes dynamic LLM platforms, and summarizes DADR + Keyword buckets", () => {
    const aio = buildAiOverviewsKeywordProjection(
      "2027-01",
      [
        { keyword: "specialty coffee", searchVolume: 12000, currentRank: 4, hasAiOverview: true },
        { keyword: "pour over coffee", searchVolume: 4000, currentRank: 12, hasAiOverview: false },
      ],
      []
    );
    expect(aio.totalMonitoredKeywords).toBe(2);
    expect(aio.currentAioKeywords).toBe(1);
    expect(aio.sixMonthScenarios).toHaveLength(6);

    expect(normalizeLlmPlatformName("chatgpt.com / referral").platform).toBe("ChatGPT");
    expect(normalizeLlmPlatformName("perplexity.ai").platform).toBe("Perplexity");
    const custom = normalizeLlmPlatformName("copilot.microsoft.com");
    expect(custom.detectedDynamically).toBe(true);

    const llm = buildLlmReferralProjection("2027-01", []);
    expect(llm.platforms.map((p) => p.platform)).toContain("ChatGPT");
    expect(llm.platforms.map((p) => p.platform)).toContain("Claude");

    const dadr = buildDadrProjection(
      "2027-01",
      { da: 18, dr: 15, spamScore: 2, referringDomains: 500, pageSpeedMobile: 85, pageSpeedDesktop: 100 },
      []
    );
    expect(dadr.daAssessment.independentGain).toBe(2);
    expect(dadr.drAssessment.independentGain).toBe(3);
    expect(dadr.sixMonthDaScenarios).toHaveLength(6);
    expect(dadr.sixMonthDrScenarios).toHaveLength(6);
    expect(dadr.expectedDrGrowth6m).toBeGreaterThan(0);

    const dadrMid = buildDadrProjection(
      "2027-01",
      { da: 35, dr: 48, spamScore: 2, referringDomains: 800, pageSpeedMobile: 85, pageSpeedDesktop: 100 },
      []
    );
    expect(dadrMid.daAssessment.independentGain).toBe(1);
    expect(dadrMid.drAssessment.independentGain).toBe(1);

    const kw = buildKeywordRankingOverview(
      [
        { keyword: "specialty coffee", searchVolume: 900, currentRank: 4, hasAiOverview: true },
        { keyword: "client portal login", searchVolume: 120000, currentRank: 8, hasAiOverview: false },
        { keyword: "best specialty coffee beans", searchVolume: 85000, currentRank: 35, hasAiOverview: false },
      ],
      [],
      "all_serps",
      "Quarterly"
    );
    expect(kw.periodUnit).toBe("Quarterly");
    expect(kw.currentBucketCounts["4-5"]).toBe(1);
    expect(kw.currentBucketCounts["Not in Top 20"]).toBe(1);
    expect(kw.projectedBucketCounts["1-3"]).toBe(1);
    expect(kw.normalizedCount).toBe(2);
    expect(kw.abnormalHighSvCount).toBe(1);
    expect(kw.navigationalLoginCount).toBe(1);
    expect(kw.projectedNonBrandedTrafficP4).toBeGreaterThan(0);
  });
});

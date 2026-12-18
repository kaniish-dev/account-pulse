import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { CLIENTS } from "@/lib/data/seed";
import {
  buildAiOverviewsKeywordProjection,
  buildAiVisibilityProjection,
  buildDadrProjection,
  buildKeywordRankingOverview,
  buildLlmReferralProjection,
  buildNonBrandedClicksForecast,
} from "./forecastSystem";
import { buildKpiTargetComparisonRows, buildSeoGeoPlanWorkbook } from "./planExcel";

describe("6-Tab SEO & GEO Plan Excel Generator & KPI Target Matrix", () => {
  it("builds exact 6 tabs for 3M/6M current journey, SEP past year trends, projections, keywords, roadmap, and competitor opportunities", () => {
    const client = CLIENTS.find((c) => c.id === "costseg") ?? CLIENTS[0];
    const nonBranded = buildNonBrandedClicksForecast(client, []);
    const dadr = buildDadrProjection(
      "2027-01",
      { da: 19, dr: 31, spamScore: 1, referringDomains: 290, pageSpeedMobile: 80, pageSpeedDesktop: 95 },
      []
    );
    const aiVisibility = buildAiVisibilityProjection("2027-01", null, null);
    const aiOverviews = buildAiOverviewsKeywordProjection(
      "2027-01",
      [
        { keyword: "cost segregation study", searchVolume: 1900, currentRank: 4, hasAiOverview: true },
        { keyword: "tax depreciation software", searchVolume: 700, currentRank: 32, hasAiOverview: false },
      ],
      []
    );
    const llmReferral = buildLlmReferralProjection("2027-01", []);
    const keywordModel = buildKeywordRankingOverview(
      [
        { keyword: "cost segregation study", searchVolume: 1900, currentRank: 4, hasAiOverview: true },
        { keyword: "tax depreciation software", searchVolume: 700, currentRank: 32, hasAiOverview: false },
      ],
      []
    );

    const targets = buildKpiTargetComparisonRows({
      nonBranded,
      dadr,
      aiVisibility,
      aiOverviews,
      llmReferral,
      keywordModel,
      kpiTargets: {
        nonBrandedClicks6mTarget: 9500,
        mozDa6mTarget: 24,
        ahrefsDr6mTarget: 38,
        aiVisibilityScoreTarget: 45,
        aiCitationsTarget: 60,
        aioKeywordsTarget: 12,
        llmReferrals6mTarget: 250,
        top20KeywordsTarget: 2,
        updatedAt: "2026-12-18",
      },
    });
    expect(targets.length).toBe(8);
    expect(targets.find((t) => t.kpiKey === "non_branded")?.target6m).toBe("9,500");

    const wb3 = buildSeoGeoPlanWorkbook({
      client,
      journeyMonths: 3,
      todayISO: "2026-12-18",
      nonBranded,
      dadr,
      aiVisibility,
      aiOverviews,
      llmReferral,
      keywordModel,
      kpiTargets: {
        nonBrandedClicks6mTarget: 9500,
        mozDa6mTarget: 24,
        ahrefsDr6mTarget: 38,
        aiVisibilityScoreTarget: 45,
        aiCitationsTarget: 60,
        aioKeywordsTarget: 12,
        llmReferrals6mTarget: 250,
        top20KeywordsTarget: 2,
        updatedAt: "2026-12-18",
      },
      competitors: [
        {
          id: "c1",
          clientId: client.id,
          domain: "kbkg.com",
          dr: 55,
          estOrganicTraffic: 42000,
          referringDomains: 1800,
          visibilityChangePct: 12,
          source: "Ahrefs Manual Export",
          capturedAt: "2026-12-10",
        },
      ],
      wowMomReports: [],
      scopeItems: [],
      scopeSummary: null,
      implementations: [],
    });

    expect(wb3.SheetNames).toEqual([
      "Current Journey (3M)",
      "Past Year Trends (SEP KPI)",
      "Projections (AI, NB, DA-DR)",
      "Keywords & Projections",
      "MoM Roadmap (SEO & GEO)",
      "Additional Opportunities",
    ]);

    const kwRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb3.Sheets["Keywords & Projections"]
    );
    expect(kwRows.some((r) => r.Keyword === "Bucket: Not in Top 20")).toBe(true);
    expect(kwRows.some((r) => r.Keyword === "Bucket: 21-50")).toBe(false);

    const oppRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb3.Sheets["Additional Opportunities"]
    );
    const categories = oppRows.map((r) => String(r.Category));
    expect(categories).toContain("Page Dimensions");
    expect(categories).toContain("Third-Party Platform Optimization");
    expect(categories).toContain("Reviews Posting (SCRUB)");
    expect(categories).toContain("AI Listicles & Citations");
  });
});

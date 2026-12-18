import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  DEFAULT_BGO_DIMENSIONS,
  classifyBlueprintBand,
  computeBlueprintHealth,
  computeImplementationHealth,
} from "./blueprintHealth";
import {
  buildKeywordProjection,
  classifyRankingBucket,
  computeTargetRule,
  getCtrForPosition,
  projectAuthorityMetric,
} from "./keywordForecast";
import { generateClientPptxBuffer } from "./pptxGenerator";
import { parseGoogleKeywordPlannerBuffer } from "./keywordPlanner";
import { parseSepWorkbook } from "./sepParser";
import { summarizeWowMomReport } from "./wowMom";

describe("Blueprint v1.1 3-Pillar Health Engine", () => {
  it("computes exact 50/25/25 composite score and assigns Green/Amber/Orange/Red bands", () => {
    const bgo = DEFAULT_BGO_DIMENSIONS.map((d) => ({ ...d, score: 88 }));
    const res = computeBlueprintHealth({
      clientId: "c1",
      seoScore: 90,
      bgoDimensions: bgo,
      implementationItems: [
        {
          id: "1",
          clientId: "c1",
          recommendation: "Schema",
          category: "Technical",
          recommendedDate: "2026-12-01",
          deliveredDate: "2026-12-03",
          responsibleParty: "Agency",
          status: "Verified",
        },
      ],
    });
    // 90*0.5 + 88*0.25 + 100*0.25 = 45 + 22 + 25 = 92
    expect(res.overallScore).toBe(92);
    expect(res.band).toBe("green");
    expect(classifyBlueprintBand(84, true).band).toBe("amber");
    expect(classifyBlueprintBand(65, true).band).toBe("orange");
    expect(classifyBlueprintBand(42, true).band).toBe("red");
  });

  it("returns Insufficient Data rather than zero when a required pillar is missing", () => {
    const bgo = DEFAULT_BGO_DIMENSIONS.map((d) => ({ ...d, score: null }));
    const res = computeBlueprintHealth({
      clientId: "c2",
      seoScore: 80,
      bgoDimensions: bgo,
      implementationItems: [],
    });
    expect(res.overallScore).toBeNull();
    expect(res.band).toBe("insufficient_data");
    expect(res.provisionalScore).toBe(80);
  });

  it("grants fair agency delivery credit when deliverable is awaiting client dev", () => {
    const summary = computeImplementationHealth([
      {
        id: "1",
        clientId: "c1",
        recommendation: "Canonical JSON-LD",
        category: "Technical",
        recommendedDate: "2026-12-01",
        deliveredDate: "2026-12-04",
        responsibleParty: "Client",
        status: "Awaiting client approval",
        blocker: "Client dev backlog",
      },
    ]);
    expect(summary.agencyDeliveryPct).toBe(100);
    expect(summary.clientAdoptionPct).toBe(0);
    expect(summary.clientBlockedCount).toBe(1);
    expect(summary.score).toBe(84);
  });
});

describe("Blueprint v1.1 Keyword Projection, CTR Curves & DA/DR Tables", () => {
  it("applies boundary-inclusive Excel Target Rules (all 8 tiers) and ranking buckets without collapsing N/A", () => {
    expect(computeTargetRule(0, 4)?.targetLabel).toBe("Top 3");
    expect(computeTargetRule(100, 35)?.targetLabel).toBe("Top 15");
    expect(computeTargetRule(400, 35)?.targetLabel).toBe("Top 20");
    expect(computeTargetRule(1000, 10)?.targetLabel).toBe("Top 3");
    expect(computeTargetRule(1001, 10)?.targetLabel).toBe("Top 5");
    expect(computeTargetRule(1500, 15)?.targetLabel).toBe("Maintain Top 20");
    expect(computeTargetRule(8000, 8)?.targetLabel).toBe("Maintain Top 10");
    expect(computeTargetRule(10001, "Not in Top 100")?.targetLabel).toBe("N/A");
    expect(classifyRankingBucket(3)).toBe("1-3");
    expect(classifyRankingBucket(20)).toBe("11-20");
    expect(classifyRankingBucket(21)).toBe("Not in Top 20");
    expect(classifyRankingBucket(51)).toBe("Not in Top 20");
    expect(classifyRankingBucket("N/A")).toBe("N/A");
    expect(classifyRankingBucket("Not in Top 20")).toBe("Not in Top 20");
    expect(classifyRankingBucket("Not in Top 100")).toBe("Not in Top 20");
  });

  it("uses exact All SERPs vs With AI Overview CTR curves for Pos 1-10 and normalizes login/abnormal S/V queries", () => {
    expect(getCtrForPosition(1, "all_serps")).toBe(20.02);
    expect(getCtrForPosition(1, "with_ai_overview")).toBe(9.69);
    expect(getCtrForPosition(11, "all_serps")).toBeNull();
    const row = buildKeywordProjection({
      keyword: "luxury lakeside wedding venue",
      pageType: "Pillar",
      searchVolume: 4000,
      currentRank: 4,
      hasAiOverview: true,
    });
    expect(row.targetLabel).toBe("Top 3");
    expect(row.periods[3].projectedTraffic).toBeGreaterThan(0);

    const loginRow = buildKeywordProjection({
      keyword: "client portal login sign in",
      searchVolume: 9000,
      currentRank: 2,
    });
    expect(loginRow.normalizationFlag).toBe("Navigational / Login Normalized");
    expect(loginRow.excludedFromBaseline).toBe(true);

    const highSvRow = buildKeywordProjection({
      keyword: "coffee",
      searchVolume: 120000,
      currentRank: 8,
    });
    expect(highSvRow.normalizationFlag).toBe("Abnormal High S/V (>50k)");
    expect(highSvRow.normalizedSearchVolume).toBe(50000);
  });

  it("evaluates Moz DA and Ahrefs DR independently against the 6 benchmark tiers", () => {
    const da18 = projectAuthorityMetric("DA", 18);
    const dr15 = projectAuthorityMetric("DR", 15);
    expect(da18.independentGain).toBe(2);
    expect(da18.projectedNextScore).toBe(20);
    expect(dr15.independentGain).toBe(3);
    expect(dr15.projectedNextScore).toBe(18);

    const da35 = projectAuthorityMetric("DA", 35);
    const dr48 = projectAuthorityMetric("DR", 48);
    const dr64 = projectAuthorityMetric("DR", 64);
    expect(da35.independentGain).toBe(1);
    expect(dr48.independentGain).toBe(1);
    expect(dr64.timeframeLabel).toBe("1.5 months");
  });
});

describe("WOW/MOM, Master SEP Parsing & PPTX Generation", () => {
  it("computes WOW diffs cleanly and shields zero denominators", () => {
    const rep = summarizeWowMomReport({
      id: "r1",
      clientId: "lakeview",
      cadence: "WOW",
      currentPeriodLabel: "W2",
      previousPeriodLabel: "W1",
      kpis: [
        { metric: "Clicks", section: "Overall", unit: "count", previousValue: 100, currentValue: 125 },
        { metric: "Zero Base", section: "Overall", unit: "count", previousValue: 0, currentValue: 50 },
      ],
      queries: [
        { query: "retreat", prevClicks: 10, currClicks: 18, prevImpressions: 100, currImpressions: 200, prevPosition: 8, currPosition: 5 },
      ],
      pages: [],
    });
    expect(rep.kpis[0].pctChange).toBe(25);
    expect(rep.kpis[1].pctChange).toBeNull();
    expect(rep.topWins[0].positionDiff).toBe(3);
  });

  it("parses VIP-style SEP .xlsx workbooks and flags duplicate uploads", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { "Sr. No.": 1, Tasks: "Blogs", "Total No.": 6, Delivered: 5, Remarks: "1 in QC" },
      ]),
      "MOM Deliverables"
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet([
        { Keyword: "boutique resort", "Search Volume": 3200, "Current Rank": 6 },
      ]),
      "Pillar Page Keywords"
    );
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const first = parseSepWorkbook({ buffer: buf, fileName: "sep.xlsx", clientId: "lakeview" });
    expect(first.momDeliverables).toHaveLength(1);
    expect(first.momDeliverables[0].difference).toBe(1);
    expect(first.keywords[0].pageType).toBe("Pillar");

    const dup = parseSepWorkbook({
      buffer: buf,
      fileName: "sep.xlsx",
      clientId: "lakeview",
      existingSnapshots: [{ id: first.id, contentHash: first.contentHash }],
    });
    expect(dup.isDuplicateOfSnapshotId).toBe(first.id);
  });

  it("builds a valid .pptx zip archive buffer", async () => {
    const pptx = await generateClientPptxBuffer({
      clientName: "Lakeview Terrace",
      domain: "lakeviewterrace.example",
      accountManager: "Mei Lin",
      cadence: "Weekly",
      periodLabel: "5 Dec – 11 Dec 2026",
    });
    expect(pptx.byteLength).toBeGreaterThan(10000);
    expect(pptx.subarray(0, 2).toString("utf8")).toBe("PK");
  });

  it("supports configurable health weights/thresholds and Red-account causal diagnosis", () => {
    const bgo = DEFAULT_BGO_DIMENSIONS.map((d) => ({ ...d, score: 70 }));
    const customRes = computeBlueprintHealth({
      clientId: "c_custom",
      seoScore: 55,
      bgoDimensions: bgo,
      implementationItems: [
        {
          id: "i1",
          clientId: "c_custom",
          recommendation: "Core Web Vitals Fix",
          category: "Technical",
          recommendedDate: "2026-12-01",
          deliveredDate: "2026-12-02",
          responsibleParty: "Client",
          status: "Awaiting client approval",
          blocker: "Client dev freeze",
        },
      ],
      config: {
        performanceWeight: 60,
        serviceWeight: 20,
        coordinationWeight: 20,
        greenMin: 80,
        amberMin: 65,
        orangeMin: 45,
      },
    });
    // 55*0.6 + 70*0.2 + 84*0.2 = 33 + 14 + 16.8 = 63.8
    expect(customRes.overallScore).toBe(63.8);
    expect(customRes.band).toBe("orange");
    expect(customRes.redDiagnosis).toBe("Client implementation delay");
  });

  it("parses Google Keyword Planner TSV exports skipping GKP banner lines", () => {
    const tsv = [
      "Keyword Stats 2026-12-01 at 10:00:00",
      "December 2025 - November 2026",
      "Keyword\tCurrency\tAvg. monthly searches\tCompetition\tCompetition (indexed value)\tTop of page bid (low range)\tTop of page bid (high range)",
      "luxury lakeside wedding venue\tUSD\t4400\tMedium\t48\t$1.45\t$4.80",
      "wellness spa retreat\tUSD\t6600\tHigh\t79\t$2.10\t$6.25",
    ].join("\n");
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(tsv, "utf16le")]);
    const parsed = parseGoogleKeywordPlannerBuffer(utf16, "Keyword Stats.csv");
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].avgMonthlySearches).toBe(4400);
    expect(parsed.rows[0].competition).toBe("MEDIUM");
    expect(parsed.rows[0].competitionIndex).toBe(48);
    expect(parsed.rows[0].lowTopOfPageBid).toBe(1.45);
    expect(parsed.rows[1].highTopOfPageBid).toBe(6.25);
  });
});

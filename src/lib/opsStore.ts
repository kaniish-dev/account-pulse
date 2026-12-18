/**
 * Blueprint v1.1 Operations, Governance, & Reporting Persistence Store
 * Stored cleanly under `.data/blueprint-ops.json` (gitignored), initialized from
 * the uploaded Master SEP, WOW Analysis, and GP Status sheets for all 5 clients.
 */
import fs from "fs/promises";
import path from "path";
import { DATA_DIR, dataFilePath } from "./runtimeData";
import { normalizeDomain } from "./domains";
import {
  DEFAULT_BGO_DIMENSIONS,
  DEFAULT_HEALTH_CONFIG,
  type BgoDimensionScore,
} from "./blueprintHealth";
import { summarizeWowMomReport } from "./wowMom";
import {
  ABCOFFEE_KEYWORDS_FULL,
  ABCOFFEE_PAGES,
  ABCOFFEE_TOP24_QUERIES,
  COSTSEG_KEYWORDS_FULL,
  COSTSEG_PAGES,
  COSTSEG_TOP24_QUERIES,
  LAKEVIEW_TOP22_PAGES,
  LAKEVIEW_TOP25_QUERIES,
  VIPSHAADI_KEYWORDS_FULL,
  VIPSHAADI_PAGES,
  VIPSHAADI_TOP24_QUERIES,
} from "./data/sepDetails";
export * from "./opsTypes";
import type {
  AuditLogEntry,
  BlueprintOpsState,
} from "./opsTypes";
export type {
  AiUsageLog,
  AuditLogEntry,
  BlueprintOpsState,
  BlueprintRole,
  ClientAuthoritySnapshot,
  ClientCommunicationRecord,
  ClientContractedFlags,
  CompetitorBenchmark,
  ForecastRevisionRecord,
  HandoffAlert,
  MarketEventRecord,
  Radar37Snapshot,
  RolePermissions,
  ServiceHealthEntry,
  TeamWorkflowTask,
  WorkflowStage,
} from "./opsTypes";

const CURRENT_SEP_DATA_VERSION = 4;

function makeDefaultBgo(scores: number[]): BgoDimensionScore[] {
  return DEFAULT_BGO_DIMENSIONS.map((d, idx) => ({
    ...d,
    score: scores[idx] ?? null,
  }));
}

function createInitialOpsState(): BlueprintOpsState {
  // 1. Lakeview Terrace — real WOW Analysis (28 Nov–4 Dec vs 5–11 Dec 2026)
  const lakeviewWow = summarizeWowMomReport({
    id: "wow_lakeview_dec",
    clientId: "lakeview",
    cadence: "WOW",
    currentPeriodLabel: "5 Dec – 11 Dec 2026",
    previousPeriodLabel: "28 Nov – 4 Dec 2026",
    kpis: [
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 167, currentValue: 184 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 30907, currentValue: 12304 },
      { metric: "Overall CTR (%)", section: "Overall", unit: "pct", previousValue: 0.54, currentValue: 2.0 },
      { metric: "Avg Position", section: "Overall", unit: "rank", previousValue: 13.9, currentValue: 12.5, invertTrend: true },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 17, currentValue: 11 },
      { metric: "Non-Branded Impressions", section: "Branded vs Non-Branded", unit: "count", previousValue: 21247, currentValue: 6611 },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 52, currentValue: 56 },
      { metric: "Anonymous Clicks", section: "Overall", unit: "count", previousValue: 98, currentValue: 111 },
      { metric: "Blog Organic Clicks", section: "Blog", unit: "count", previousValue: 43, currentValue: 46 },
      { metric: "Blog Impressions", section: "Blog", unit: "count", previousValue: 27117, currentValue: 8950 },
    ],
    queries: LAKEVIEW_TOP25_QUERIES,
    pages: LAKEVIEW_TOP22_PAGES,
    genAiRows: [
      { sourceOrPage: "https://www.lakeviewterrace.com/", prevImpressions: 770, currImpressions: 406, prevClicks: 11, currClicks: 7 },
      { sourceOrPage: "/blog/questions-to-ask-assisted-living", prevImpressions: 298, currImpressions: 283, prevClicks: 4, currClicks: 3 },
      { sourceOrPage: "/blog/when-to-move-from-assisted-living-to-memory-care", prevImpressions: 181, currImpressions: 208, prevClicks: 4, currClicks: 3 },
      { sourceOrPage: "/blog/senior-moving-checklist-for-retirement-community", prevImpressions: 343, currImpressions: 364, prevClicks: 1, currClicks: 1 },
      { sourceOrPage: "/blog/life-plan-community", prevImpressions: 393, currImpressions: 348, prevClicks: 1, currClicks: 1 },
      { sourceOrPage: "/floor-plans", prevImpressions: 35, currImpressions: 38, prevClicks: 0, currClicks: 2 },
      { sourceOrPage: "/blog/right-time-to-move-to-assisted-living", prevImpressions: 274, currImpressions: 217, prevClicks: 4, currClicks: 0 },
    ],
  });

  // 2. Cost Segregation — real Weekly KPI + AI & LLM KPIs (Week 8: 27 Nov–3 Dec vs Week 9: 4–10 Dec)
  const costsegWow = summarizeWowMomReport({
    id: "wow_costseg_dec",
    clientId: "costseg",
    cadence: "WOW",
    currentPeriodLabel: "4 Dec – 10 Dec 2026 (Week 9)",
    previousPeriodLabel: "27 Nov – 3 Dec 2026 (Week 8)",
    kpis: [
      { metric: "Organic Users (GA4)", section: "Overall", unit: "count", previousValue: 81, currentValue: 92 },
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 55, currentValue: 58 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 21877, currentValue: 18867 },
      { metric: "Overall CTR (%)", section: "Overall", unit: "pct", previousValue: 0.3, currentValue: 0.3 },
      { metric: "Avg Position", section: "Overall", unit: "rank", previousValue: 11.3, currentValue: 12.0, invertTrend: true },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 40, currentValue: 45 },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 15, currentValue: 13 },
      { metric: "No. of AIO Keywords (Ahrefs)", section: "AI & LLM", unit: "count", previousValue: 54, currentValue: 53 },
      { metric: "Gen AI Clicks (AI Mode & AIO)", section: "AI & LLM", unit: "count", previousValue: 26, currentValue: 32 },
      { metric: "Gen AI Impressions", section: "AI & LLM", unit: "count", previousValue: 4984, currentValue: 4842 },
      { metric: "LLM Referral Users (ChatGPT/Perplexity)", section: "AI & LLM", unit: "count", previousValue: 24, currentValue: 31 },
      { metric: "LLM Referral Sessions", section: "AI & LLM", unit: "count", previousValue: 32, currentValue: 50 },
    ],
    queries: COSTSEG_TOP24_QUERIES,
    pages: COSTSEG_PAGES,
    genAiRows: [],
  });

  const costsegMom = summarizeWowMomReport({
    id: "mom_costseg_nov",
    clientId: "costseg",
    cadence: "MOM",
    currentPeriodLabel: "Month 2 (Nov 2026)",
    previousPeriodLabel: "Month 1 (Oct 2026)",
    kpis: [
      { metric: "Organic Users (GA4)", section: "Overall", unit: "count", previousValue: 437, currentValue: 328 },
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 376, currentValue: 292 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 47716, currentValue: 60751 },
      { metric: "Overall CTR (%)", section: "Overall", unit: "pct", previousValue: 0.79, currentValue: 0.48 },
      { metric: "Avg Position", section: "Overall", unit: "rank", previousValue: 9.3, currentValue: 10.7, invertTrend: true },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 273, currentValue: 192 },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 103, currentValue: 100 },
      { metric: "No. of AIO Keywords (Ahrefs)", section: "AI & LLM", unit: "count", previousValue: 52, currentValue: 57 },
      { metric: "Gen AI Clicks (AI Mode & AIO)", section: "AI & LLM", unit: "count", previousValue: 163, currentValue: 151 },
      { metric: "Gen AI Impressions", section: "AI & LLM", unit: "count", previousValue: 12123, currentValue: 17536 },
      { metric: "LLM Referral Users (ChatGPT/Perplexity)", section: "AI & LLM", unit: "count", previousValue: 72, currentValue: 90 },
    ],
    queries: COSTSEG_TOP24_QUERIES,
    pages: COSTSEG_PAGES,
    genAiRows: [],
  });

  // 3. AB Coffee — real SEO KPIs & AI & LLM KPIs (Week 1: 27 Nov–3 Dec vs Week 2: 4–10 Dec)
  const abcoffeeWow = summarizeWowMomReport({
    id: "wow_abcoffee_dec",
    clientId: "abcoffee",
    cadence: "WOW",
    currentPeriodLabel: "04 Dec – 10 Dec 2026 (Week 2)",
    previousPeriodLabel: "27 Nov – 03 Dec 2026 (Week 1)",
    kpis: [
      { metric: "Organic Search Users (GA4)", section: "Overall", unit: "count", previousValue: 1577, currentValue: 1451 },
      { metric: "Organic Search Sessions (GA4)", section: "Overall", unit: "count", previousValue: 2052, currentValue: 1915 },
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 1551, currentValue: 1431 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 56565, currentValue: 55179 },
      { metric: "Overall CTR (%)", section: "Overall", unit: "pct", previousValue: 2.7, currentValue: 2.6 },
      { metric: "Avg Position", section: "Overall", unit: "rank", previousValue: 10.4, currentValue: 10.7, invertTrend: true },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 1030, currentValue: 876 },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 70, currentValue: 78 },
      { metric: "No. of AIO Keywords (Ahrefs)", section: "AI & LLM", unit: "count", previousValue: 39, currentValue: 27 },
      { metric: "Gen AI Clicks (AI Mode & AIO)", section: "AI & LLM", unit: "count", previousValue: 136, currentValue: 156 },
      { metric: "Gen AI Impressions", section: "AI & LLM", unit: "count", previousValue: 9281, currentValue: 8924 },
      { metric: "AI Referral Users (ChatGPT/Gemini)", section: "AI & LLM", unit: "count", previousValue: 34, currentValue: 25 },
      { metric: "AI Referral Sessions", section: "AI & LLM", unit: "count", previousValue: 39, currentValue: 27 },
    ],
    queries: ABCOFFEE_TOP24_QUERIES,
    pages: ABCOFFEE_PAGES,
    genAiRows: [],
  });

  const abcoffeeMom = summarizeWowMomReport({
    id: "mom_abcoffee_nov",
    clientId: "abcoffee",
    cadence: "MOM",
    currentPeriodLabel: "Week 1–2 Dec Run-Rate (14d)",
    previousPeriodLabel: "1 Nov – 30 Nov 2026 (Pre-Onboarding)",
    kpis: [
      { metric: "Organic Search Users (GA4)", section: "Overall", unit: "count", previousValue: 4546, currentValue: 3028 },
      { metric: "Organic Search Sessions (GA4)", section: "Overall", unit: "count", previousValue: 6130, currentValue: 3967 },
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 4969, currentValue: 2982 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 193807, currentValue: 111744 },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 3134, currentValue: 1906 },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 258, currentValue: 148 },
    ],
    queries: ABCOFFEE_TOP24_QUERIES,
    pages: ABCOFFEE_PAGES,
    genAiRows: [],
  });

  // 4. VIP Shaadi — real New Weekly KPIs (Week 14: 28 Nov–04 Dec vs Week 15: 05–11 Dec) + Monthly KPIs (Oct vs Nov 2026)
  const vipshaadiWow = summarizeWowMomReport({
    id: "wow_vipshaadi_dec",
    clientId: "vipshaadi",
    cadence: "WOW",
    currentPeriodLabel: "05 Dec – 11 Dec 2026 (Week 15)",
    previousPeriodLabel: "28 Nov – 04 Dec 2026 (Week 14)",
    kpis: [
      { metric: "Organic Traffic (Users)", section: "Overall", unit: "count", previousValue: 6263, currentValue: 6241 },
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 1236, currentValue: 1448 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 94647, currentValue: 125066 },
      { metric: "Overall CTR (%)", section: "Overall", unit: "pct", previousValue: 1.3, currentValue: 1.2 },
      { metric: "Avg Position", section: "Overall", unit: "rank", previousValue: 6.4, currentValue: 6.3, invertTrend: true },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 365, currentValue: 379 },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 186, currentValue: 181 },
      { metric: "Blog Organic Clicks", section: "Blog", unit: "count", previousValue: 886, currentValue: 1090 },
      { metric: "Blog Impressions", section: "Blog", unit: "count", previousValue: 88620, currentValue: 119415 },
      { metric: "No. of AIO Keywords (Ahrefs)", section: "AI & LLM", unit: "count", previousValue: 203, currentValue: 329 },
      { metric: "Gen AI Clicks (AI Mode & AIO)", section: "AI & LLM", unit: "count", previousValue: 259, currentValue: 412 },
      { metric: "Gen AI Impressions", section: "AI & LLM", unit: "count", previousValue: 18883, currentValue: 30880 },
      { metric: "LLM Referral Users (ChatGPT/Perplexity)", section: "AI & LLM", unit: "count", previousValue: 18, currentValue: 20 },
    ],
    queries: VIPSHAADI_TOP24_QUERIES,
    pages: VIPSHAADI_PAGES,
    genAiRows: [],
  });

  const vipshaadiMom = summarizeWowMomReport({
    id: "mom_vipshaadi_nov",
    clientId: "vipshaadi",
    cadence: "MOM",
    currentPeriodLabel: "Nov 2026 (Month 3)",
    previousPeriodLabel: "Oct 2026 (Month 2)",
    kpis: [
      { metric: "Organic Traffic (Users)", section: "Overall", unit: "count", previousValue: 10596, currentValue: 11381 },
      { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: 1251, currentValue: 2845 },
      { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: 21134, currentValue: 191640 },
      { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 43, currentValue: 625 },
      { metric: "Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: 701, currentValue: 704 },
      { metric: "Blog Organic Clicks", section: "Blog", unit: "count", previousValue: 5, currentValue: 1534 },
      { metric: "No. of AIO Keywords (Ahrefs)", section: "AI & LLM", unit: "count", previousValue: 39, currentValue: 205 },
      { metric: "Gen AI Clicks (AI Mode & AIO)", section: "AI & LLM", unit: "count", previousValue: 321, currentValue: 550 },
      { metric: "LLM Referral Users (ChatGPT/Perplexity)", section: "AI & LLM", unit: "count", previousValue: 31, currentValue: 73 },
    ],
    queries: VIPSHAADI_TOP24_QUERIES,
    pages: VIPSHAADI_PAGES,
    genAiRows: [],
  });

  return {
    sepDataVersion: CURRENT_SEP_DATA_VERSION,
    activeRole: "Management / Manager",
    healthConfig: { ...DEFAULT_HEALTH_CONFIG },
    bgoScoresByClient: {
      lakeview: makeDefaultBgo([86, 84, 90, 82, 85, 88, 84]),
      abcoffee: makeDefaultBgo([92, 90, 94, 91, 88, 92, 90]),
      vipshaadi: makeDefaultBgo([88, 86, 90, 84, 86, 85, 88]),
      happyco: makeDefaultBgo([72, 68, 75, 62, 60, 74, 78]),
      costseg: makeDefaultBgo([54, 48, 60, 42, 55, 58, 62]),
    },
    implementationByClient: {
      costseg: [
        {
          id: "imp_cs_1",
          clientId: "costseg",
          recommendation: "Migration Checklist (WP to Prismic) — Cost Segregation",
          category: "Technical",
          recommendedDate: "2026-07-07",
          deliveredDate: "2026-07-07",
          responsibleParty: "Client",
          clientOwner: "Jonathan / Austin (Cost Seg)",
          status: "Shared with client",
          blocker: "Implementation Pending on Cost Seg engineering side",
          isOverdue: true,
        },
        {
          id: "imp_cs_2",
          clientId: "costseg",
          recommendation: "Technical Audit Fixes & Recommendations",
          category: "Technical",
          recommendedDate: "2026-07-07",
          deliveredDate: "2026-07-07",
          responsibleParty: "Client",
          clientOwner: "Cost Seg Tech",
          status: "Shared with client",
          blocker: "Implementation Pending",
          isOverdue: true,
        },
        {
          id: "imp_cs_3",
          clientId: "costseg",
          recommendation: "Keyword Research & Blog Topics / Content Strategies",
          category: "Content",
          recommendedDate: "2026-07-09",
          deliveredDate: "2026-07-10",
          responsibleParty: "Client",
          clientOwner: "Sam (Content Incharge)",
          status: "Awaiting client approval",
          blocker: "Approval Awaited from Cost Seg",
        },
        {
          id: "imp_cs_4",
          clientId: "costseg",
          recommendation: "SILO Structure, Meta Suggestions & Pillar Pages Sheet",
          category: "On-Page",
          recommendedDate: "2026-07-09",
          deliveredDate: "2026-07-13",
          responsibleParty: "Client",
          clientOwner: "Cost Seg Dev/Content",
          status: "Shared with client",
          blocker: "Implementation Pending",
          isOverdue: true,
        },
        {
          id: "imp_cs_5",
          clientId: "costseg",
          recommendation: "LLMs.txt + Bing IndexNow Guide + Review Page Outline",
          category: "GEO / AI",
          recommendedDate: "2026-07-08",
          deliveredDate: "2026-07-17",
          responsibleParty: "Client",
          clientOwner: "Cost Seg Tech",
          status: "Shared with client",
          blocker: "Implementation Pending",
        },
        {
          id: "imp_cs_6",
          clientId: "costseg",
          recommendation: "Competitor Analysis & Keyword Prompt Doc",
          category: "On-Page",
          recommendedDate: "2026-07-06",
          deliveredDate: "2026-07-13",
          responsibleParty: "Agency",
          status: "Verified",
          verificationDate: "2026-07-13",
        },
        {
          id: "imp_cs_7",
          clientId: "costseg",
          recommendation: "Schema Suggestions (Month 2)",
          category: "Technical",
          recommendedDate: "2026-07-03",
          responsibleParty: "Agency",
          status: "In progress",
          blocker: "In process with Obbserv SEO team",
        },
      ],
      abcoffee: [
        {
          id: "imp_ab_1",
          clientId: "abcoffee",
          recommendation: "Competitor Analysis, Keyword Research, Tech Audit, Blog Ideas & Schema Suggestions",
          category: "Technical",
          recommendedDate: "2026-12-03",
          deliveredDate: "2026-12-08",
          responsibleParty: "Agency",
          clientOwner: "Devrishee Upadhyay",
          status: "Verified",
          verificationDate: "2026-12-09",
        },
        {
          id: "imp_ab_2",
          clientId: "abcoffee",
          recommendation: "Sentiment Analysis - Reddit",
          category: "GEO / AI",
          recommendedDate: "2026-12-08",
          deliveredDate: "2026-12-08",
          responsibleParty: "Agency",
          status: "Verified",
          verificationDate: "2026-12-08",
        },
        {
          id: "imp_ab_3",
          clientId: "abcoffee",
          recommendation: "Google Merchant Center Audit + Prompt Research + Silo Structure",
          category: "Technical",
          recommendedDate: "2026-12-09",
          responsibleParty: "Agency",
          status: "In progress",
          blocker: "In Progress in AB Coffee SEP Task Tracker",
        },
        {
          id: "imp_ab_4",
          clientId: "abcoffee",
          recommendation: "Meta Suggestions, ALT Text Suggestions, LLM.txt & Content Strategy",
          category: "On-Page",
          recommendedDate: "2026-12-10",
          responsibleParty: "Agency",
          status: "Not shared",
          blocker: "Queued — Not Started in SEP Task Tracker",
        },
      ],
      vipshaadi: [
        {
          id: "imp_vip_1",
          clientId: "vipshaadi",
          recommendation: "GA/GSC Audit, Competitor Analysis, Keyword Ecosystem, Tech Audit & Spam Disavow",
          category: "Technical",
          recommendedDate: "2026-02-14",
          deliveredDate: "2026-02-24",
          responsibleParty: "Agency",
          status: "Verified",
          verificationDate: "2026-02-24",
        },
        {
          id: "imp_vip_2",
          clientId: "vipshaadi",
          recommendation: "SILO Structure / Page Placement (depends on 12–13 new pages live)",
          category: "On-Page",
          recommendedDate: "2026-02-26",
          deliveredDate: "2026-02-26",
          responsibleParty: "Client",
          clientOwner: "Ritika Gupta / Swanand Pisat",
          status: "Shared with client",
          blocker: "Implementation Pending until 12–13 service pages go live",
        },
        {
          id: "imp_vip_3",
          clientId: "vipshaadi",
          recommendation: "Content Strategies for New Service Pages",
          category: "Content",
          recommendedDate: "2026-02-27",
          deliveredDate: "2026-02-27",
          responsibleParty: "Client",
          clientOwner: "Ritika Gupta",
          status: "Awaiting client approval",
          blocker: "Approval pending from VIP Shaadi brand team",
        },
      ],
      lakeview: [
        {
          id: "imp_lv_1",
          clientId: "lakeview",
          recommendation: "Sitewide 301 Redirects: Trailing-Slash to Non-Trailing-Slash URLs",
          category: "Technical",
          recommendedDate: "2026-12-04",
          deliveredDate: "2026-12-05",
          responsibleParty: "Client",
          clientOwner: "Lakeview Web Dev",
          status: "Shared with client",
          dueDate: "2026-12-15",
          blocker: "Pending trailing-slash inconsistency flagged in Dec 5–11 WOW Summary",
          isOverdue: true,
        },
        {
          id: "imp_lv_2",
          clientId: "lakeview",
          recommendation: "Re-index 2 Deindexed Blog URLs (/blog/respite-care & skilled-nursing)",
          category: "Technical",
          recommendedDate: "2026-12-11",
          responsibleParty: "Agency",
          status: "In progress",
          blocker: "Blog impressions fell 66.99% WoW (27,117 → 8,950) due to 2 deindexed URLs",
        },
        {
          id: "imp_lv_3",
          clientId: "lakeview",
          recommendation: "Memory Care & Assisted Living Blog Optimization (/blog/when-to-move...)",
          category: "Content",
          recommendedDate: "2026-12-01",
          deliveredDate: "2026-12-08",
          responsibleParty: "Agency",
          status: "Verified",
          verificationDate: "2026-12-11",
        },
      ],
      happyco: [
        {
          id: "imp_hc_1",
          clientId: "happyco",
          recommendation: "Nov-26 Guest Post Batch (rizzpickups.com, fameimpactmagazine.com, culturaldaily.com, zylomagazine.com)",
          category: "Off-Page",
          recommendedDate: "2026-11-01",
          deliveredDate: "2026-11-28",
          responsibleParty: "Agency",
          status: "Verified",
          verificationDate: "2026-12-01",
        },
        {
          id: "imp_hc_2",
          clientId: "happyco",
          recommendation: "Replace dropped Apr-26 GP row (goodmenproject.com) & reconcile full SEO SEP tab",
          category: "Off-Page",
          recommendedDate: "2026-04-15",
          responsibleParty: "Agency",
          status: "In progress",
          blocker: "49/50 GPs live across Feb–Nov 2026; awaiting full SEO/Content SEP workbook",
        },
      ],
    },
    momDeliverablesByClient: {
      costseg: [
        { srNo: "1", task: "Website Content (Blog/Pillar Outlines — client writes)", totalNo: 10, delivered: 7, difference: 3, remarks: "Brand Info: Cost Seg produces onsite drafts; Obbserv delivers 5 content strategies" },
        { srNo: "2", task: "Backlinks (Crafted + Web 2.0 + Listings)", totalNo: 20, delivered: 14, difference: 6, remarks: "Tracked in Off Page Activities sheet" },
        { srNo: "3", task: "Guest Post (GP on actual)", totalNo: 5, delivered: 3, difference: 2, remarks: "Obbserv produces & places GP on actuals" },
      ],
      happyco: [
        { srNo: "1", task: "Website Content", totalNo: 10, delivered: 0, difference: 10, remarks: "Insufficient Data — only GP Status CSV uploaded" },
        { srNo: "2", task: "Backlinks", totalNo: 20, delivered: 0, difference: 20, remarks: "Insufficient Data — awaiting full SEP sheet" },
        { srNo: "3", task: "Guest Post", totalNo: 5, delivered: 4, difference: 1, remarks: "49 live GPs Feb–Nov 2026 (4/5 live in Nov-26 CSV)" },
      ],
      lakeview: [
        { srNo: "1", task: "Website Content", totalNo: 5, delivered: 4, difference: 1, remarks: "Assisted living & memory care blogs active; 2 URLs require re-indexing" },
        { srNo: "2", task: "Backlinks", totalNo: 25, delivered: 19, difference: 6, remarks: "Scope target 25/mo" },
        { srNo: "3", task: "Guest Post", totalNo: 5, delivered: 4, difference: 1, remarks: "Scope target 5/mo" },
      ],
      abcoffee: [
        { srNo: "1", task: "Website Content", totalNo: 5, delivered: 5, difference: 0, remarks: "Blog Ideas - 5 Done; 10 onsite strategies in SEP" },
        { srNo: "2", task: "Backlinks", totalNo: 30, delivered: 12, difference: 18, remarks: "In Progress — Dec onboarding Month 1" },
        { srNo: "3", task: "PR", totalNo: 5, delivered: 2, difference: 3, remarks: "AI Listicle / PR Research Based on AI Citations in progress" },
        { srNo: "4", task: "Guest Post", totalNo: 5, delivered: 2, difference: 3, remarks: "GP Content in progress" },
      ],
      vipshaadi: [
        { srNo: "1", task: "Website Content", totalNo: 15, delivered: 12, difference: 3, remarks: "From VIP Shaadi MOM Deliverables (10 Pillar + 2 Blog / writeups)" },
        { srNo: "2", task: "Backlinks (Crafted)", totalNo: 35, delivered: 35, difference: 0, remarks: "Completed (35/35 in Month 1 & Month 2 MOM sheets)" },
        { srNo: "3", task: "Guest Post (Contextual GP on actual)", totalNo: 5, delivered: 5, difference: 0, remarks: "Completed (15 M1 / 10 M2 contextual GPs)" },
      ],
    },
    wowMomReports: [lakeviewWow, costsegWow, costsegMom, abcoffeeWow, abcoffeeMom, vipshaadiWow, vipshaadiMom],
    radar37ByClient: {
      costseg: {
        clientId: "costseg",
        capturedAt: "2026-12-10",
        aiVisibilityPct: null,
        promptsTracking: null,
        promptsCiting: null,
        promptsMentioning: null,
        visibilityScore: null,
        brandMentions: null,
        websiteCitations: null,
        uniqueCitedPages: null,
        shareOfVoicePct: null,
        sourceLabel: "Radar 37 Not Populated in Cost Seg SEP Sheet (Blank)",
      },
      abcoffee: {
        clientId: "abcoffee",
        capturedAt: "2026-12-10",
        aiVisibilityPct: null,
        promptsTracking: null,
        promptsCiting: null,
        promptsMentioning: null,
        visibilityScore: null,
        brandMentions: null,
        websiteCitations: null,
        uniqueCitedPages: null,
        shareOfVoicePct: null,
        sourceLabel: "Radar 37 Marked NA in AB Coffee AI & LLM KPIs Tab",
      },
    },
    keywordsByClient: {
      costseg: COSTSEG_KEYWORDS_FULL,
      abcoffee: ABCOFFEE_KEYWORDS_FULL,
      vipshaadi: VIPSHAADI_KEYWORDS_FULL,
      lakeview: [
        { keyword: "lakeview terrace altoona", pageType: "Pillar", searchVolume: 720, currentRank: 1, brandTerms: ["lakeview terrace"], hasAiOverview: false, historicalClicks: [10, 6] },
        { keyword: "lakeview terrace", pageType: "Pillar", searchVolume: 1300, currentRank: 10, brandTerms: ["lakeview terrace"], hasAiOverview: false, historicalClicks: [8, 6] },
        { keyword: "11 signs it might be time for assisted living", pageType: "Blog", searchVolume: 880, currentRank: 3, brandTerms: ["lakeview terrace"], hasAiOverview: true, historicalClicks: [3, 2] },
        { keyword: "respite care", pageType: "Blog", searchVolume: 2400, currentRank: 2, brandTerms: ["lakeview terrace"], hasAiOverview: true, historicalClicks: [1, 0] },
        { keyword: "life plan communities", pageType: "Pillar", searchVolume: 4400, currentRank: 27, brandTerms: ["lakeview terrace"], hasAiOverview: true, historicalClicks: [1, 0] },
        { keyword: "retirement communities in central florida", pageType: "Pillar", searchVolume: 3600, currentRank: 13, brandTerms: ["lakeview terrace"], hasAiOverview: true, historicalClicks: [1, 0] },
        { keyword: "continuing care retirement community florida", pageType: "Pillar", searchVolume: 1900, currentRank: 16, brandTerms: ["lakeview terrace"], hasAiOverview: true, historicalClicks: [12, 15] },
        { keyword: "independent living lake county fl", pageType: "Pillar", searchVolume: 590, currentRank: 7, brandTerms: ["lakeview terrace"], hasAiOverview: false, historicalClicks: [18, 21] },
        { keyword: "senior living altoona fl", pageType: "Pillar", searchVolume: 480, currentRank: 4, brandTerms: ["lakeview terrace"], hasAiOverview: false, historicalClicks: [14, 16] },
        { keyword: "memory care facilities near eustis fl", pageType: "Blog", searchVolume: 390, currentRank: 11, brandTerms: ["lakeview terrace"], hasAiOverview: true, historicalClicks: [5, 7] },
      ],
      happyco: [
        { keyword: "property inspection software", pageType: "Pillar", searchVolume: 5400, currentRank: 9, brandTerms: ["happyco", "happy co"], hasAiOverview: true, historicalClicks: [120, 134] },
        { keyword: "multifamily maintenance software", pageType: "Pillar", searchVolume: 2900, currentRank: 6, brandTerms: ["happyco", "happy co"], hasAiOverview: true, historicalClicks: [96, 108] },
        { keyword: "rental property inspection app", pageType: "Pillar", searchVolume: 3600, currentRank: 5, brandTerms: ["happyco", "happy co"], hasAiOverview: false, historicalClicks: [148, 155] },
        { keyword: "apartment make ready checklist", pageType: "Blog", searchVolume: 1600, currentRank: 12, brandTerms: ["happyco", "happy co"], hasAiOverview: true, historicalClicks: [42, 49] },
        { keyword: "work order management for apartments", pageType: "Pillar", searchVolume: 1300, currentRank: 14, brandTerms: ["happyco", "happy co"], hasAiOverview: true, historicalClicks: [31, 36] },
        { keyword: "happyco", pageType: "Pillar", searchVolume: 6600, currentRank: 1, brandTerms: ["happyco", "happy co"], hasAiOverview: false, historicalClicks: [890, 912] },
      ],
    },
    authorityByClient: {
      costseg: { da: 19, dr: 31, spamScore: 1, referringDomains: 895, pageSpeedMobile: 80, pageSpeedDesktop: 96 },
      abcoffee: { da: 21, dr: 34, spamScore: 2, referringDomains: 500, pageSpeedMobile: 85, pageSpeedDesktop: 100 },
      lakeview: { da: 28, dr: 36, spamScore: 2, referringDomains: 412, pageSpeedMobile: 78, pageSpeedDesktop: 94 },
      vipshaadi: { da: 42, dr: 51, spamScore: 1, referringDomains: 1840, pageSpeedMobile: 82, pageSpeedDesktop: 97 },
      happyco: { da: 48, dr: 62, spamScore: 1, referringDomains: 2650, pageSpeedMobile: 84, pageSpeedDesktop: 98 },
    },
    contractedByClient: {
      costseg: { seo: true, geo: true, offPage: true, blogs: true, momDeliverables: true },
      abcoffee: { seo: true, geo: true, offPage: true, blogs: true, momDeliverables: true },
      vipshaadi: { seo: true, geo: true, offPage: true, blogs: true, momDeliverables: true },
      lakeview: { seo: true, geo: true, offPage: true, blogs: true, momDeliverables: true },
      happyco: { seo: true, geo: false, offPage: true, blogs: true, momDeliverables: true },
    },
    workflowTasks: [
      {
        id: "wf_cs_1",
        clientId: "costseg",
        title: "Schema Suggestions (Month 2)",
        assigneeRole: "SEO Execution",
        assigneeName: "Shivendra Singh",
        stage: "Execution",
        dueDate: "2026-12-16",
        qcReviewer: "Ajaypal Singh Rathore",
        reworkCount: 0,
        inMasterSep: true,
        chatDoneClaimed: false,
        updatedAt: "2026-12-15T10:30:00Z",
      },
      {
        id: "wf_ab_1",
        clientId: "abcoffee",
        title: "Google Merchant Center Audit + Silo Structure + Prompt Research",
        assigneeRole: "SEO Execution",
        assigneeName: "Pari Jain",
        stage: "Execution",
        dueDate: "2026-12-17",
        qcReviewer: "Shivendra Singh",
        reworkCount: 0,
        inMasterSep: true,
        chatDoneClaimed: false,
        updatedAt: "2026-12-15T12:00:00Z",
      },
      {
        id: "wf_lv_1",
        clientId: "lakeview",
        title: "Investigate 2 Deindexed Blog URLs & Trailing-Slash 301 Redirect Brief",
        assigneeRole: "SEO Execution",
        assigneeName: "SEO Team",
        stage: "Submitted for QC",
        dueDate: "2026-12-16",
        qcReviewer: "Account Manager",
        reworkCount: 0,
        inMasterSep: true,
        chatDoneClaimed: false,
        updatedAt: "2026-12-15T11:30:00Z",
      },
      {
        id: "wf_vip_1",
        clientId: "vipshaadi",
        title: "Reddit Threads (0/5) & Comments (0/50) Execution + Service Page Approval",
        assigneeRole: "Outreach",
        assigneeName: "Outreach Team",
        stage: "Delivery verification",
        dueDate: "2026-12-18",
        qcReviewer: "Ajaypal Singh Rathore",
        reworkCount: 0,
        inMasterSep: true,
        chatDoneClaimed: false,
        updatedAt: "2026-12-15T14:20:00Z",
      },
    ],
    handoffAlerts: [
      {
        id: "alert_cs_1",
        clientId: "costseg",
        type: "approved_no_client_email",
        severity: "high",
        message: "Cost Seg has 8 completed Obbserv deliverables marked 'Implementation Pending' or 'Approval Awaited' (WP→Prismic migration, Tech Audit, SILO, Meta, LLMs.txt).",
        owner: "Rajat Vyas / Tahir Sabunwala (AM)",
        resolved: false,
        detectedAt: "2026-12-15T09:00:00Z",
      },
      {
        id: "alert_lv_1",
        clientId: "lakeview",
        type: "am_sla_breach",
        severity: "high",
        message: "Lakeview Terrace WOW (Dec 5–11): Blog impressions fell 66.99% (27,117 → 8,950) with 2 deindexed blogs & pending sitewide trailing-slash 301 redirect.",
        owner: "Lakeview AM",
        resolved: false,
        detectedAt: "2026-12-15T11:00:00Z",
      },
      {
        id: "alert_hc_1",
        clientId: "happyco",
        type: "missing_from_sep",
        severity: "medium",
        message: "Happy Co. GP CSV shows 49/50 placements live across Feb–Nov 2026; 1 Apr-26 row (goodmenproject.com) has no live URL & Website Content/Backlinks SEP sheets are pending.",
        owner: "Account Manager",
        resolved: false,
        detectedAt: "2026-12-15T12:30:00Z",
      },
    ],
    communicationLogs: [
      {
        id: "comm_lv_1",
        clientId: "lakeview",
        channel: "Email",
        subject: "Weekly WOW Analysis (Dec 5–11) — Clicks +10.2%, Trailing-Slash & Blog Deindexing Action",
        draftBody:
          "Hi Lakeview team, overall clicks rose from 167 to 184 (+10.2%) with CTR doubling from 0.54% to 2.00% and average position improving 13.9 → 12.5. However, 2 blog URLs (including /blog/respite-care) were deindexed, lowering impressions 30,907 → 12,304. Please prioritize the sitewide 301 trailing-slash redirect so we can resubmit for indexing.",
        humanApproved: false,
        status: "Draft (Awaiting Human Approval)",
      },
      {
        id: "comm_cs_1",
        clientId: "costseg",
        channel: "Email",
        subject: "Cost Segregation Week 9 Update — AIO & LLM Sessions Up + Pending Implementations",
        draftBody:
          "Hi Jonathan & Austin, organic users grew +13.6% WoW (81 → 92), non-branded clicks grew 40 → 45, and LLM sessions jumped +56% (32 → 50). To unlock rankings for high-volume head terms (8,100/mo), please prioritize the pending WP→Prismic checklist, Tech Audit fixes, and LLMs.txt deployment.",
        humanApproved: false,
        status: "Draft (Awaiting Human Approval)",
      },
    ],
    sepSnapshots: [
      {
        id: "sep_costseg_init",
        clientId: "costseg",
        fileName: "Master_SEP_-_Cost_Seg_.xlsx",
        contentHash: "imported_costseg_2026_12",
        importedAt: "2026-12-16T11:37:00Z",
        sheetNames: [
          "Brand Information",
          "Task Tracker",
          "Weekly KPI",
          "AI & LLM KPIs",
          "Keyword Tracker - USA",
          "Keywords Tracker - Blog",
          "Content Tracker",
          "Off Page Activities",
          "GP content tracker",
        ],
        brandInfo: {
          brandName: "Cost Segregation",
          domain: "https://www.costsegregation.com/",
          obbservPocs: ["Rajat Vyas (AM)", "Tahir Sabunwala (AM)", "Hitendra Singh Rathore (SEO Head)", "Ajaypal Singh Rathore (Lead)", "Shivendra Singh"],
          brandPocs: ["Jonathan", "Austin", "Sam (Content)"],
          toolAccessNotes: ["GA4, GTM, GSC access requested on vagir@opositive.io"],
        },
        momDeliverables: [],
        tasks: [],
        keywords: [],
        warnings: ["Radar 37 rows blank in AI & LLM KPIs tab; 9 Obbserv tasks awaiting Cost Seg client implementation/approval."],
      },
      {
        id: "sep_abcoffee_init",
        clientId: "abcoffee",
        fileName: "abcoffee_-_Master_SEP.xlsx",
        contentHash: "imported_abcoffee_2026_12",
        importedAt: "2026-12-16T11:37:00Z",
        sheetNames: [
          "Brand Information",
          "SEO KPIs",
          "AI & LLM KPIs",
          "Task Tracker",
          "Keywords Tracker - Pillar Page",
          "Keywords Tracker - Blog ",
          "Off-Page Tracker",
          "Outreach Tracker",
        ],
        brandInfo: {
          brandName: "AB Coffee",
          domain: "https://abcoffee.in/",
          obbservPocs: ["Krishna Goud (AM)", "Rajat Vyas (AM Lead)", "Ajaypal Singh Rathore", "Shivendra Singh", "Pari Jain"],
          brandPocs: ["Devrishee Upadhyay", "Aditi Sharma"],
          toolAccessNotes: ["GA4, GTM, GSC & Google Merchant Center full access needed on vagir@opositive.io"],
        },
        momDeliverables: [],
        tasks: [],
        keywords: [],
        warnings: ["Radar 37 prompt metrics marked NA in Week 1–2; Google Merchant Center audit & Silo in progress."],
      },
      {
        id: "sep_vipshaadi_init",
        clientId: "vipshaadi",
        fileName: "Copy_of_VIP_Shaadi_-_SEP_.xlsx",
        contentHash: "imported_vipshaadi_2026_12",
        importedAt: "2026-12-15T17:07:00Z",
        sheetNames: [
          "Brand Information",
          "MOM Deliverables",
          "New Weekly KPIs",
          "Monthly KPIs",
          "New Pillar Page Keywords Rankin",
          "Task Tracker",
          "Off - Page Tracker",
          "GP Site - Tracker",
          "Main - Reddit Posting Tracker ",
        ],
        brandInfo: {
          brandName: "VIP Shaadi",
          domain: "https://www.vipshaadi.com/",
          obbservPocs: ["Anadi Rawat (AM Lead)", "Hitendra Singh Rathore (SEO Head)", "Ajaypal Singh Rathore"],
          brandPocs: ["Ritika Gupta", "Swanand Pisat"],
          toolAccessNotes: ["GA, GTM, GSC verified on obbservclient@gmail.com"],
        },
        momDeliverables: [],
        tasks: [],
        keywords: [],
        warnings: ["Service page content approval & SILO implementation depend on 12–13 new service pages going live."],
      },
      {
        id: "sep_lakeview_init",
        clientId: "lakeview",
        fileName: "_WOW_Analysis_(5th_Dec_-_11th_Dec._vs_28_Nov_-_4_Dec_)_-_Lakeview_Terrace.xlsx",
        contentHash: "imported_lakeview_2026_12",
        importedAt: "2026-12-15T17:07:00Z",
        sheetNames: ["Summary", "Queries", "Pages", "Blog Performance", "GEN AI Impressions", "Independent living & Continuing"],
        brandInfo: {
          brandName: "Lakeview Terrace",
          domain: "https://www.lakeviewterrace.com/",
          obbservPocs: ["Account Manager / SEO Team"],
          brandPocs: ["Lakeview Terrace Team (Altoona, FL)"],
          toolAccessNotes: ["GSC & GEN AI Impressions verified for 28 Nov–11 Dec 2026"],
        },
        momDeliverables: [],
        tasks: [],
        keywords: [],
        warnings: ["2 blog URLs deindexed during Dec 5–11; sitewide trailing-slash 301 redirect pending."],
      },
      {
        id: "sep_happyco_init",
        clientId: "happyco",
        fileName: "Happy_Co_-_SEP(GP_Status).csv",
        contentHash: "imported_happyco_2026_12",
        importedAt: "2026-12-16T11:37:00Z",
        sheetNames: ["GP Status CSV (50 rows, 49 Live Feb-26 to Nov-26)"],
        brandInfo: {
          brandName: "Happy Co.",
          domain: "https://happy.co/",
          obbservPocs: ["Outreach / Backlink Team"],
          brandPocs: ["Happy Co. Property Operations Team"],
          toolAccessNotes: ["Only GP Status CSV uploaded; GSC/GA4/On-page SEP workbook pending"],
        },
        momDeliverables: [],
        tasks: [],
        keywords: [],
        warnings: ["5 GP/mo cadence across Feb–Nov 2026 (49 Live, 1 unlinked in Apr-26); full SEO & Website Content SEP pending."],
      },
    ],
    serviceHealthByClient: {
      costseg: [
        { service: "SEO", owner: "Ajaypal / Shivendra", scopeSummary: "Technical Audit, SILO, Meta, 10 Content Strategies", plannedQty: 10, deliveredQty: 7, healthScore: 80, status: "Watch" },
        { service: "GEO / AI SEO", owner: "Shivendra Singh", scopeSummary: "LLMs.txt, Prompt Doc, AIO & LLM Tracking", plannedQty: 5, deliveredQty: 5, healthScore: 86, status: "Healthy" },
        { service: "Reddit / Forum Marketing", owner: "Obbserv Outreach", scopeSummary: "2 threads + 10 comments", plannedQty: 12, deliveredQty: 10, healthScore: 83, status: "Watch" },
      ],
      abcoffee: [
        { service: "SEO", owner: "Ajaypal / Pari Jain", scopeSummary: "Tech Audit, Keyword Research, 5 Website Content + 30 Backlinks", plannedQty: 35, deliveredQty: 17, healthScore: 76, status: "Watch" },
        { service: "Google Merchant Center", owner: "Pari Jain", scopeSummary: "Merchant Center Feed Audit (In Progress)", plannedQty: 1, deliveredQty: 0, healthScore: 60, status: "Watch" },
        { service: "Reddit / Forum Marketing", owner: "Obbserv Outreach", scopeSummary: "Sentiment Analysis Done + 4T / 20C roadmap", plannedQty: 24, deliveredQty: 8, healthScore: 78, status: "Watch" },
        { service: "Digital PR", owner: "Outreach Team", scopeSummary: "5 PR + 5 GP targets", plannedQty: 10, deliveredQty: 4, healthScore: 74, status: "Watch" },
      ],
      vipshaadi: [
        { service: "SEO", owner: "Anadi Rawat / Ajaypal", scopeSummary: "15 Website Content + 35 Crafted Backlinks + 5 GP", plannedQty: 55, deliveredQty: 52, healthScore: 91, status: "Healthy" },
        { service: "GEO / AI SEO", owner: "Ajaypal Singh Rathore", scopeSummary: "AIO KWs (203→329) & Gen AI Clicks (259→412)", plannedQty: 10, deliveredQty: 10, healthScore: 94, status: "Healthy" },
        { service: "Reddit / Forum Marketing", owner: "Outreach Team", scopeSummary: "Reddit Threads & Comments (M2 completed; current pending)", plannedQty: 55, deliveredQty: 33, healthScore: 72, status: "Watch" },
      ],
      lakeview: [
        { service: "SEO", owner: "Obbserv SEO", scopeSummary: "5 Website Content + 25 Backlinks + 5 GP", plannedQty: 35, deliveredQty: 27, healthScore: 79, status: "Watch" },
        { service: "GEO / AI SEO", owner: "Obbserv GEO", scopeSummary: "GEN AI Impressions & Blog AI Citations", plannedQty: 6, deliveredQty: 5, healthScore: 84, status: "Watch" },
      ],
      happyco: [
        { service: "SEO", owner: "Outreach / AM", scopeSummary: "10 Website Content + 20 Backlinks + 5 GP/mo", plannedQty: 35, deliveredQty: 4, healthScore: null, status: "Insufficient Data" },
        { service: "Digital PR", owner: "Outreach Team", scopeSummary: "49 Live Guest Posts (Feb–Nov 2026 CSV)", plannedQty: 50, deliveredQty: 49, healthScore: 96, status: "Healthy" },
      ],
    },
    competitorsByClient: {
      costseg: [
        { id: "comp_cs_1", clientId: "costseg", domain: "diycostseg.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
        { id: "comp_cs_2", clientId: "costseg", domain: "recostseg.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
        { id: "comp_cs_3", clientId: "costseg", domain: "costsegez.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
        { id: "comp_cs_4", clientId: "costseg", domain: "getabode.co", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
      ],
      abcoffee: [
        { id: "comp_ab_1", clientId: "abcoffee", domain: "bluetokaicoffee.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
        { id: "comp_ab_2", clientId: "abcoffee", domain: "thirdwavecoffeeroasters.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
        { id: "comp_ab_3", clientId: "abcoffee", domain: "starbucks.in", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-10" },
      ],
      vipshaadi: [
        { id: "comp_vip_1", clientId: "vipshaadi", domain: "elitematrimony.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-11" },
        { id: "comp_vip_2", clientId: "vipshaadi", domain: "shubbhvivah.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-11" },
        { id: "comp_vip_3", clientId: "vipshaadi", domain: "imperialmatrimonial.com", dr: null, estOrganicTraffic: null, referringDomains: null, visibilityChangePct: null, source: "Ahrefs Manual Export", capturedAt: "2026-12-11" },
      ],
    },
    marketEvents: [
      {
        id: "mkt_1",
        date: "2026-12-11",
        category: "Tracking / GA4 Issue",
        title: "Lakeview Terrace: 2 blog URLs deindexed & trailing-slash duplication",
        affectedIndustries: ["Senior living / CCRC (US)"],
        severity: "high",
        notes: "Impacted /blog/respite-care (15,768 → 57 impressions) and skilled-nursing blog. Implement sitewide 301 trailing-slash redirect.",
      },
      {
        id: "mkt_2",
        date: "2026-11-28",
        category: "Google Core Update",
        title: "November Core Update Rollout Completed",
        affectedIndustries: ["All", "Coffee D2C (India)", "Real-estate tax services (US)"],
        severity: "medium",
        notes: "Monitor non-branded SERP volatility and validate Ahrefs competitor exports before updating projection baselines.",
      },
    ],
    forecastRevisions: [
      {
        id: "frev_1",
        clientId: "vipshaadi",
        version: "v2.0 (Dec 2026 Week 15)",
        cadence: "Twice-Monthly Check",
        previousProjectedTraffic: 1200,
        revisedProjectedTraffic: 1550,
        actualObservedTraffic: 1448,
        errorPct: -6.6,
        confirmedObservations: [
          "Overall GSC clicks climbed 1,236 → 1,448 (+17.2% WoW); Blog clicks 886 → 1,090",
          "Pillar keywords in Top 3 jumped 12 → 19 and AIO keywords rose 203 → 329",
        ],
        supportingEvidence: [
          "Crafted Backlinks (35/35) & Contextual GP deliveries completed in MOM",
          "10+ Pillar matrimony head/long-tail keywords entered positions 1–5",
        ],
        contradictoryEvidence: [
          "12–13 new service pages still awaiting live client deployment & SILO push",
        ],
        missingInformation: ["Radar 37 prompt-level export"],
        confidenceLevel: "High",
        revisionReason: "Twice-monthly check calibrated upward following sustained W12–W15 blog & AIO growth.",
        correctiveAction: "Follow up on new service page deployment to unlock pending SILO impact.",
        preservedPriorModel: true,
        createdAt: "2026-12-15T10:00:00Z",
      },
    ],
    auditLogs: [
      {
        id: "aud_sep_import_1",
        user: "System Ingestion",
        role: "Super Administrator",
        timestamp: "2026-12-16T11:45:00Z",
        clientId: "costseg",
        action: "Loaded real SEP / WOW / GP datasets for all 5 clients",
        previousValue: "Illustrative prototype seed",
        updatedValue: "Verified 5-client SEP & WOW snapshots (Cost Seg, AB Coffee, VIP Shaadi, Lakeview, Happy Co)",
        source: "Uploaded Master SEP / WOW / GP Files",
        approvalStatus: "System Logged",
      },
    ],
    aiBudgetMonthlyUsd: 50,
    aiFallbackEnabled: true,
    aiUsageLogs: [
      {
        id: "ai_1",
        provider: "Deterministic Engine",
        model: "rule-template-v1",
        operation: "SEP Workbook & WOW Aggregation (Zero-token)",
        clientId: "lakeview",
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        cacheHit: true,
        fallbackUsed: true,
        timestamp: "2026-12-16T11:45:00Z",
      },
    ],
  };
}

const OPS_FILE = dataFilePath("blueprint-ops.json");
let opsCache: { value: BlueprintOpsState; expiresAt: number } | null = null;
const OPS_CACHE_TTL_MS = 30_000;

export async function readOpsState(): Promise<BlueprintOpsState> {
  if (opsCache && Date.now() < opsCache.expiresAt) {
    return opsCache.value;
  }
  const initial = createInitialOpsState();
  try {
    const raw = await fs.readFile(OPS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<BlueprintOpsState>;
    if (!parsed.sepDataVersion || parsed.sepDataVersion < CURRENT_SEP_DATA_VERSION) {
      const upgraded: BlueprintOpsState = {
        ...initial,
        activeRole: parsed.activeRole ?? initial.activeRole,
        healthConfig: { ...DEFAULT_HEALTH_CONFIG, ...(parsed.healthConfig ?? {}) },
        aiBudgetMonthlyUsd: parsed.aiBudgetMonthlyUsd ?? initial.aiBudgetMonthlyUsd,
        aiFallbackEnabled: parsed.aiFallbackEnabled ?? initial.aiFallbackEnabled,
        aiUsageLogs: parsed.aiUsageLogs?.length ? parsed.aiUsageLogs : initial.aiUsageLogs,
      };
      await writeOpsState(upgraded);
      return upgraded;
    }
    const merged: BlueprintOpsState = {
      ...initial,
      ...parsed,
      healthConfig: { ...DEFAULT_HEALTH_CONFIG, ...(parsed.healthConfig ?? {}) },
      momDeliverablesByClient:
        (parsed.sepSnapshots?.length ?? 0) > 0
          ? {
              ...initial.momDeliverablesByClient,
              ...(parsed.momDeliverablesByClient ?? {}),
            }
          : initial.momDeliverablesByClient,
      serviceHealthByClient: {
        ...initial.serviceHealthByClient,
        ...(parsed.serviceHealthByClient ?? {}),
      },
      competitorsByClient: {
        ...initial.competitorsByClient,
        ...(parsed.competitorsByClient ?? {}),
      },
      relationshipByClient: parsed.relationshipByClient ?? {},
      communicationByClient: parsed.communicationByClient ?? {},
      brandRegexByClient: parsed.brandRegexByClient ?? {},
      marketEvents: parsed.marketEvents ?? initial.marketEvents,
      forecastRevisions: parsed.forecastRevisions ?? initial.forecastRevisions,
      auditLogs: parsed.auditLogs ?? initial.auditLogs,
    };
    opsCache = { value: merged, expiresAt: Date.now() + OPS_CACHE_TTL_MS };
    return merged;
  } catch {
    opsCache = { value: initial, expiresAt: Date.now() + OPS_CACHE_TTL_MS };
    return initial;
  }
}

export function appendAuditLog(
  ops: BlueprintOpsState,
  entry: Omit<AuditLogEntry, "id" | "timestamp">
): void {
  ops.auditLogs = [
    {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    },
    ...(ops.auditLogs ?? []),
  ].slice(0, 120);
}

export async function writeOpsState(state: BlueprintOpsState): Promise<void> {
  opsCache = { value: state, expiresAt: Date.now() + OPS_CACHE_TTL_MS };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OPS_FILE, JSON.stringify(state, null, 2), "utf8");
}

/**
 * Sync a client's configured competitor domains into `ops.competitorsByClient`
 * while preserving any existing benchmark metrics (DR, traffic, etc.).
 */
export async function syncClientCompetitorsInOps(
  clientId: string,
  competitors: string[]
): Promise<void> {
  const ops = await readOpsState();
  const existing = ops.competitorsByClient[clientId] ?? [];
  const byDomain = new Map(
    existing.map((c) => [normalizeDomain(c.domain) || c.domain.toLowerCase(), c])
  );
  const today = new Date().toISOString().slice(0, 10);

  const next = competitors.map((raw, idx) => {
    const domain = normalizeDomain(raw) || raw.trim().toLowerCase();
    const prev = byDomain.get(domain);
    if (prev) return { ...prev, domain };
    return {
      id: `comp_${clientId}_${Date.now()}_${idx}`,
      clientId,
      domain,
      dr: null,
      estOrganicTraffic: null,
      referringDomains: null,
      visibilityChangePct: null,
      source: "Client Profile" as const,
      capturedAt: today,
    };
  });

  const unchanged =
    existing.length === next.length &&
    existing.every((e, i) => (normalizeDomain(e.domain) || e.domain.toLowerCase()) === next[i].domain);
  if (unchanged) return;

  ops.competitorsByClient[clientId] = next;
  await writeOpsState(ops);
}

export function getMonthlyAiSpend(state: BlueprintOpsState): {
  spentUsd: number;
  budgetUsd: number;
  pctUsed: number;
  budgetExhausted: boolean;
} {
  const spentUsd =
    Math.round(state.aiUsageLogs.reduce((s, l) => s + l.costUsd, 0) * 10000) / 10000;
  const pctUsed =
    state.aiBudgetMonthlyUsd > 0
      ? Math.round((spentUsd / state.aiBudgetMonthlyUsd) * 1000) / 10
      : 0;
  return {
    spentUsd,
    budgetUsd: state.aiBudgetMonthlyUsd,
    pctUsed,
    budgetExhausted: state.aiBudgetMonthlyUsd > 0 && spentUsd >= state.aiBudgetMonthlyUsd,
  };
}

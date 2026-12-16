/**
 * Blueprint v1.1 WOW (Week-over-Week) & MOM (Month-over-Month) Comparison Engine
 * Matches the Lakeview Terrace WOW Analysis structure (Summary, Queries, Pages,
 * Blog Performance, GEN AI Impressions, Category KPIs) and supports MOM mode.
 */
import * as XLSX from "xlsx";

export type ComparisonCadence = "WOW" | "MOM";

export interface KpiComparisonRow {
  metric: string;
  section: "Overall" | "Branded vs Non-Branded" | "Blog" | "AI & LLM" | "Authority & Tech";
  unit: "count" | "pct" | "rank" | "seconds" | "score";
  previousValue: number | null;
  currentValue: number | null;
  diff: number | null;
  pctChange: number | null; // e.g., +12.5 means +12.5%
  invertTrend?: boolean; // true for Avg Position (lower rank = better)
  note?: string;
}

export interface QueryComparisonRow {
  query: string;
  isBranded: boolean;
  category?: string;
  prevClicks: number;
  currClicks: number;
  clicksDiff: number;
  prevImpressions: number;
  currImpressions: number;
  impressionsDiff: number;
  prevPosition: number | null;
  currPosition: number | null;
  positionDiff: number | null; // prev - curr (+ means rank improved)
}

export interface PageComparisonRow {
  url: string;
  isBlog: boolean;
  prevClicks: number;
  currClicks: number;
  clicksDiff: number;
  prevImpressions: number;
  currImpressions: number;
  impressionsDiff: number;
}

export interface GenAiComparisonRow {
  sourceOrPage: string;
  prevImpressions: number;
  currImpressions: number;
  prevClicks: number;
  currClicks: number;
  clicksDiff: number;
}

export interface WowMomReport {
  id: string;
  clientId: string;
  cadence: ComparisonCadence;
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  kpis: KpiComparisonRow[];
  queries: QueryComparisonRow[];
  pages: PageComparisonRow[];
  genAiRows: GenAiComparisonRow[];
  whatsWorking: string[];
  worthWatching: string[];
  topDips: QueryComparisonRow[];
  topWins: QueryComparisonRow[];
  createdAt: string;
}

export function computeKpiComparison(
  rows: Omit<KpiComparisonRow, "diff" | "pctChange">[]
): KpiComparisonRow[] {
  return rows.map((r) => {
    if (r.previousValue === null || r.currentValue === null) {
      return { ...r, diff: null, pctChange: null };
    }
    const rawDiff = r.currentValue - r.previousValue;
    const diff = Math.round(rawDiff * 100) / 100;
    const pctChange =
      r.previousValue === 0
        ? null
        : Math.round(((rawDiff / Math.abs(r.previousValue)) * 100) * 10) / 10;
    return {
      ...r,
      diff,
      pctChange,
    };
  });
}

export function computeQueryComparisons(
  rows: {
    query: string;
    isBranded?: boolean;
    category?: string;
    prevClicks: number;
    currClicks: number;
    prevImpressions: number;
    currImpressions: number;
    prevPosition: number | null;
    currPosition: number | null;
  }[]
): QueryComparisonRow[] {
  return rows.map((r) => ({
    query: r.query,
    isBranded: Boolean(r.isBranded),
    category: r.category,
    prevClicks: r.prevClicks,
    currClicks: r.currClicks,
    clicksDiff: r.currClicks - r.prevClicks,
    prevImpressions: r.prevImpressions,
    currImpressions: r.currImpressions,
    impressionsDiff: r.currImpressions - r.prevImpressions,
    prevPosition: r.prevPosition,
    currPosition: r.currPosition,
    positionDiff:
      r.prevPosition !== null && r.currPosition !== null
        ? Math.round((r.prevPosition - r.currPosition) * 10) / 10
        : null,
  }));
}

export function summarizeWowMomReport(params: {
  id: string;
  clientId: string;
  cadence: ComparisonCadence;
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  kpis: Omit<KpiComparisonRow, "diff" | "pctChange">[];
  queries: Parameters<typeof computeQueryComparisons>[0];
  pages: Omit<PageComparisonRow, "clicksDiff" | "impressionsDiff">[];
  genAiRows?: Omit<GenAiComparisonRow, "clicksDiff">[];
  customWhatsWorking?: string[];
  customWorthWatching?: string[];
}): WowMomReport {
  const computedKpis = computeKpiComparison(params.kpis);
  const computedQueries = computeQueryComparisons(params.queries);
  const computedPages: PageComparisonRow[] = params.pages.map((p) => ({
    ...p,
    clicksDiff: p.currClicks - p.prevClicks,
    impressionsDiff: p.currImpressions - p.prevImpressions,
  }));
  const computedGenAi: GenAiComparisonRow[] = (params.genAiRows || []).map((g) => ({
    ...g,
    clicksDiff: g.currClicks - g.prevClicks,
  }));

  const topWins = [...computedQueries]
    .filter((q) => q.clicksDiff > 0)
    .sort((a, b) => b.clicksDiff - a.clicksDiff)
    .slice(0, 8);

  const topDips = [...computedQueries]
    .filter((q) => q.clicksDiff < 0)
    .sort((a, b) => a.clicksDiff - b.clicksDiff)
    .slice(0, 8);

  const whatsWorking =
    params.customWhatsWorking && params.customWhatsWorking.length > 0
      ? params.customWhatsWorking
      : computedKpis
          .filter((k) => {
            if (k.pctChange === null) return false;
            return k.invertTrend ? (k.diff ?? 0) < 0 : k.pctChange > 0;
          })
          .slice(0, 4)
          .map(
            (k) =>
              `${k.metric} improved to ${k.currentValue ?? "N/A"} (${k.pctChange && k.pctChange > 0 ? `+${k.pctChange}%` : `${k.pctChange}%`}).`
          );

  const worthWatching =
    params.customWorthWatching && params.customWorthWatching.length > 0
      ? params.customWorthWatching
      : computedKpis
          .filter((k) => {
            if (k.pctChange === null) return false;
            return k.invertTrend ? (k.diff ?? 0) > 0 : k.pctChange < -5;
          })
          .slice(0, 4)
          .map(
            (k) =>
              `${k.metric} softened to ${k.currentValue ?? "N/A"} (${k.pctChange}% vs previous period).`
          );

  return {
    id: params.id,
    clientId: params.clientId,
    cadence: params.cadence,
    currentPeriodLabel: params.currentPeriodLabel,
    previousPeriodLabel: params.previousPeriodLabel,
    kpis: computedKpis,
    queries: computedQueries,
    pages: computedPages,
    genAiRows: computedGenAi,
    whatsWorking,
    worthWatching,
    topDips,
    topWins,
    createdAt: new Date().toISOString(),
  };
}

function toNumber(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const n = Number(String(v ?? "").replace(/[%,$]/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

/**
 * Parses a Lakeview-format WOW / MOM Excel workbook into a structured WowMomReport.
 */
export function parseWowMomWorkbook(params: {
  buffer: Buffer;
  clientId: string;
  cadence: ComparisonCadence;
  currentPeriodLabel?: string;
  previousPeriodLabel?: string;
}): WowMomReport {
  const wb = XLSX.read(params.buffer, { type: "buffer" });

  // Parse Summary sheet if present
  const summaryName = wb.SheetNames.find((n) =>
    n.toLowerCase().includes("summary")
  );
  const kpis: Omit<KpiComparisonRow, "diff" | "pctChange">[] = [];
  if (summaryName) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[summaryName],
      { defval: "" }
    );
    for (const r of rows) {
      const keys = Object.keys(r);
      const metric = String(r[keys[0]] ?? "").trim();
      if (!metric || metric.toLowerCase().includes("metric")) continue;
      const numericKeys = keys.slice(1).filter((k) => !Number.isNaN(toNumber(r[k])) && String(r[k]).trim() !== "");
      if (numericKeys.length >= 2) {
        const currVal = toNumber(r[numericKeys[0]]);
        const prevVal = toNumber(r[numericKeys[1]]);
        const lower = metric.toLowerCase();
        kpis.push({
          metric,
          section: lower.includes("blog")
            ? "Blog"
            : lower.includes("ai") || lower.includes("llm") || lower.includes("gen")
            ? "AI & LLM"
            : lower.includes("brand")
            ? "Branded vs Non-Branded"
            : "Overall",
          unit: lower.includes("ctr")
            ? "pct"
            : lower.includes("position")
            ? "rank"
            : "count",
          currentValue: currVal,
          previousValue: prevVal,
          invertTrend: lower.includes("position"),
        });
      }
    }
  }

  // Parse Queries sheet
  const queriesName = wb.SheetNames.find((n) =>
    n.toLowerCase().includes("quer")
  );
  const queries: Parameters<typeof computeQueryComparisons>[0] = [];
  if (queriesName) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[queriesName],
      { defval: "" }
    );
    for (const r of rows.slice(0, 120)) {
      const keys = Object.keys(r);
      const query = String(r[keys[0]] ?? "").trim();
      if (!query || query.toLowerCase() === "top queries") continue;
      const currClicksKey = keys.find((k) => /curr.*click|this.*click|clicks/i.test(k));
      const prevClicksKey = keys.find((k) => /prev.*click|last.*click/i.test(k));
      const currImpKey = keys.find((k) => /curr.*imp|impressions/i.test(k));
      const prevImpKey = keys.find((k) => /prev.*imp/i.test(k));
      const currPosKey = keys.find((k) => /curr.*pos|position/i.test(k));
      const prevPosKey = keys.find((k) => /prev.*pos/i.test(k));
      queries.push({
        query,
        currClicks: currClicksKey ? toNumber(r[currClicksKey]) : 0,
        prevClicks: prevClicksKey ? toNumber(r[prevClicksKey]) : 0,
        currImpressions: currImpKey ? toNumber(r[currImpKey]) : 0,
        prevImpressions: prevImpKey ? toNumber(r[prevImpKey]) : 0,
        currPosition: currPosKey && r[currPosKey] !== "" ? toNumber(r[currPosKey]) : null,
        prevPosition: prevPosKey && r[prevPosKey] !== "" ? toNumber(r[prevPosKey]) : null,
      });
    }
  }

  // Parse Pages / Blog sheet
  const pagesName = wb.SheetNames.find((n) =>
    n.toLowerCase().includes("page")
  );
  const pages: Omit<PageComparisonRow, "clicksDiff" | "impressionsDiff">[] = [];
  if (pagesName) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[pagesName],
      { defval: "" }
    );
    for (const r of rows.slice(0, 80)) {
      const keys = Object.keys(r);
      const url = String(r[keys[0]] ?? "").trim();
      if (!url || !url.includes("/")) continue;
      const currClicksKey = keys.find((k) => /curr.*click|clicks/i.test(k));
      const prevClicksKey = keys.find((k) => /prev.*click/i.test(k));
      const currImpKey = keys.find((k) => /curr.*imp|impressions/i.test(k));
      const prevImpKey = keys.find((k) => /prev.*imp/i.test(k));
      pages.push({
        url,
        isBlog: url.toLowerCase().includes("blog"),
        currClicks: currClicksKey ? toNumber(r[currClicksKey]) : 0,
        prevClicks: prevClicksKey ? toNumber(r[prevClicksKey]) : 0,
        currImpressions: currImpKey ? toNumber(r[currImpKey]) : 0,
        prevImpressions: prevImpKey ? toNumber(r[prevImpKey]) : 0,
      });
    }
  }

  return summarizeWowMomReport({
    id: `wow_${Date.now()}`,
    clientId: params.clientId,
    cadence: params.cadence,
    currentPeriodLabel: params.currentPeriodLabel || "Current Period",
    previousPeriodLabel: params.previousPeriodLabel || "Previous Period",
    kpis,
    queries,
    pages,
  });
}

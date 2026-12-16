import type { MonthPoint } from "./types";

export interface ParsedSheet {
  columns: string[];
  rows: Record<string, unknown>[];
  suggestedMonth: string | null;
  suggestedMetric: string | null;
}

const MONTH_HINTS = ["month", "date", "period", "week", "month-year", "monthyear"];
const METRIC_HINTS = ["clicks", "organic clicks", "sessions", "organic", "traffic", "users", "visits", "organic traffic"];

/** Parse an uploaded .csv/.xlsx file (ArrayBuffer) into columns + rows. */
export async function parseWorkbook(buf: ArrayBuffer): Promise<ParsedSheet> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array", cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  const columns = rows.length ? Object.keys(rows[0]) : [];

  const lower = columns.map((c) => c.toLowerCase().trim());
  const findBy = (hints: string[]) => {
    for (const h of hints) {
      const i = lower.findIndex((c) => c === h);
      if (i >= 0) return columns[i];
    }
    for (const h of hints) {
      const i = lower.findIndex((c) => c.includes(h));
      if (i >= 0) return columns[i];
    }
    return null;
  };

  let suggestedMonth = findBy(MONTH_HINTS);
  let suggestedMetric = findBy(METRIC_HINTS);

  // If no metric hint matched, pick the most-numeric column (that isn't the month).
  if (!suggestedMetric && rows.length) {
    let best: string | null = null;
    let bestScore = -1;
    for (const c of columns) {
      if (c === suggestedMonth) continue;
      const score = rows.filter((r) => typeof toNum(r[c]) === "number").length;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    suggestedMetric = best;
  }
  if (!suggestedMonth && columns.length) suggestedMonth = columns[0];

  return { columns, rows, suggestedMonth, suggestedMetric };
}

function toNum(v: unknown): number | string {
  if (typeof v === "number") return v;
  const n = Number(String(v).replace(/[,\s]/g, ""));
  return Number.isFinite(n) && String(v).trim() !== "" ? n : String(v);
}

/** Normalise a month cell to "YYYY-MM". Returns null if it can't. */
export function normaliseMonth(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  if (!s) return null;
  // YYYY-MM or YYYY/MM
  let m = s.match(/^(\d{4})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  // MM/YYYY or MM-YYYY
  m = s.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, "0")}`;
  // Mon YYYY / Mon-YY  (e.g. "Jan 2026", "Jan-26")
  const names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  m = s.toLowerCase().match(/([a-z]{3})[a-z]*[\s-/]*'?(\d{2,4})/);
  if (m) {
    const mi = names.indexOf(m[1]);
    if (mi >= 0) {
      let yr = m[2];
      if (yr.length === 2) yr = `20${yr}`;
      return `${yr}-${String(mi + 1).padStart(2, "0")}`;
    }
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return null;
}

/** Build a monthly clicks series. Weekly rows are summed into their month. */
export function buildHistory(
  rows: Record<string, unknown>[],
  monthCol: string,
  metricCol: string
): MonthPoint[] {
  const byMonth = new Map<string, number>();
  for (const r of rows) {
    const month = normaliseMonth(r[monthCol]);
    if (!month) continue;
    const val = toNum(r[metricCol]);
    if (typeof val !== "number") continue;
    byMonth.set(month, (byMonth.get(month) ?? 0) + val);
  }
  return Array.from(byMonth.entries())
    .map(([month, clicks]) => ({ month, clicks: Math.round(clicks) }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

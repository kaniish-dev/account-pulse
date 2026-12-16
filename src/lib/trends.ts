import type { Client, MonthPoint } from "./types";
import { toUSD } from "./money";

export type TrendDirection = "up" | "down" | "neutral";

export interface ParsedTrend {
  numeric: number | null;
  direction: TrendDirection;
  indicator: string;
  formatted: string;
}

const MISSING_TOKENS = new Set(["", "n/a", "na", "null", "undefined", "nan", "—", "--", "-"]);

/**
 * Safely parses numeric or formatted string values (e.g. "+15%", "-4%", "1,250", "N/A")
 * into a finite number, or null when missing/non-numeric.
 */
export function parseMetricTrendValue(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return Object.is(value, -0) ? 0 : value;
  }
  const trimmed = value.trim();
  if (MISSING_TOKENS.has(trimmed.toLowerCase())) return null;

  // Strip percentage symbols, commas, currency signs, and internal whitespace
  const cleaned = trimmed.replace(/[%,$\s]/g, "");
  if (MISSING_TOKENS.has(cleaned.toLowerCase())) return null;

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Object.is(num, -0) ? 0 : num;
}

/**
 * Formats a parsed metric value according to conditional trend rules:
 * - > 0: leading "+" and upward indicator
 * - < 0: leading "-" and downward indicator
 * - === 0: "0" + unit (e.g. "0%")
 * - null/missing: "—"
 */
export function formatMetricTrend(
  value: number | string | null | undefined,
  opts: {
    unit?: string;
    decimals?: number;
    indicatorStyle?: "arrow" | "triangle";
  } = {}
): ParsedTrend {
  const unit = opts.unit ?? "%";
  const decimals = opts.decimals ?? (unit === "%" ? 1 : 0);
  const upGlyph = opts.indicatorStyle === "triangle" ? "▲" : "↑";
  const downGlyph = opts.indicatorStyle === "triangle" ? "▼" : "↓";

  const numeric = parseMetricTrendValue(value);
  if (numeric === null) {
    return { numeric: null, direction: "neutral", indicator: "", formatted: "—" };
  }

  // Round to requested precision so tiny floating-point values that round to 0 behave as 0
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(numeric * factor) / factor;
  const normalized = Object.is(rounded, -0) ? 0 : rounded;

  if (normalized === 0) {
    return {
      numeric: 0,
      direction: "neutral",
      indicator: "",
      formatted: `0${unit}`,
    };
  }

  const absStr = Math.abs(normalized).toLocaleString(undefined, {
    minimumFractionDigits: decimals > 0 && !Number.isInteger(normalized) ? decimals : 0,
    maximumFractionDigits: decimals,
  });

  if (normalized > 0) {
    return {
      numeric: normalized,
      direction: "up",
      indicator: upGlyph,
      formatted: `+${absStr}${unit}`,
    };
  }

  return {
    numeric: normalized,
    direction: "down",
    indicator: downGlyph,
    formatted: `-${absStr}${unit}`,
  };
}

/** Month-over-month organic clicks trend (%) from the last two months of history. */
export function computeClicksTrendPct(history: MonthPoint[]): number | null {
  if (history.length < 2) return null;
  const prev = history[history.length - 2].clicks;
  const last = history[history.length - 1].clicks;
  if (prev <= 0) return null;
  return ((last - prev) / prev) * 100;
}

/** Latest month's clicks variance vs monthlyTarget (%). */
export function computeTargetDeltaPct(history: MonthPoint[], monthlyTarget: number): number | null {
  if (history.length === 0 || monthlyTarget <= 0) return null;
  const last = history[history.length - 1].clicks;
  return ((last - monthlyTarget) / monthlyTarget) * 100;
}

/** Planned-hours headroom (%) — positive when under plan, negative when over plan. */
export function computeWorkloadHeadroomPct(usedPct: number): number {
  return (1 - usedPct) * 100;
}

/** Portfolio-wide MoM organic clicks trend (%) summed across clients with >=2 months. */
export function computePortfolioClicksTrendPct(clients: Client[]): number | null {
  let prevTotal = 0;
  let lastTotal = 0;
  let count = 0;
  for (const c of clients) {
    if (c.history.length >= 2) {
      prevTotal += c.history[c.history.length - 2].clicks;
      lastTotal += c.history[c.history.length - 1].clicks;
      count++;
    }
  }
  if (count === 0 || prevTotal <= 0) return null;
  return ((lastTotal - prevTotal) / prevTotal) * 100;
}

/** Total portfolio monthly retainer normalized to USD. */
export function computeTotalRetainerUSD(clients: Client[]): number {
  return clients.reduce((sum, c) => sum + toUSD(c.retainer, c.currency), 0);
}

import { describe, expect, it } from "vitest";
import { formatMetricTrend, parseMetricTrendValue } from "./trends";

describe("parseMetricTrendValue", () => {
  it("parses numeric values accurately", () => {
    expect(parseMetricTrendValue(12.5)).toBe(12.5);
    expect(parseMetricTrendValue(-8.2)).toBe(-8.2);
    expect(parseMetricTrendValue(0)).toBe(0);
    expect(parseMetricTrendValue(-0)).toBe(0);
  });

  it("parses formatted percentage and comma-separated strings safely", () => {
    expect(parseMetricTrendValue("+15%")).toBe(15);
    expect(parseMetricTrendValue("-4%")).toBe(-4);
    expect(parseMetricTrendValue("+1,250")).toBe(1250);
    expect(parseMetricTrendValue("-8.2%")).toBe(-8.2);
    expect(parseMetricTrendValue("0%")).toBe(0);
  });

  it("returns null for missing or non-numeric inputs", () => {
    expect(parseMetricTrendValue(null)).toBeNull();
    expect(parseMetricTrendValue(undefined)).toBeNull();
    expect(parseMetricTrendValue("N/A")).toBeNull();
    expect(parseMetricTrendValue("n/a")).toBeNull();
    expect(parseMetricTrendValue("")).toBeNull();
    expect(parseMetricTrendValue("—")).toBeNull();
    expect(parseMetricTrendValue(Number.NaN)).toBeNull();
  });
});

describe("formatMetricTrend", () => {
  it("formats positive values with leading + and upward indicator", () => {
    expect(formatMetricTrend(12.5)).toEqual({
      numeric: 12.5,
      direction: "up",
      indicator: "↑",
      formatted: "+12.5%",
    });
    expect(formatMetricTrend("+15%", { indicatorStyle: "triangle" })).toEqual({
      numeric: 15,
      direction: "up",
      indicator: "▲",
      formatted: "+15%",
    });
    expect(formatMetricTrend(45, { unit: "", decimals: 0 })).toEqual({
      numeric: 45,
      direction: "up",
      indicator: "↑",
      formatted: "+45",
    });
  });

  it("formats negative values with - and downward indicator", () => {
    expect(formatMetricTrend("-8.2%")).toEqual({
      numeric: -8.2,
      direction: "down",
      indicator: "↓",
      formatted: "-8.2%",
    });
    expect(formatMetricTrend(-12, { unit: "", decimals: 0, indicatorStyle: "triangle" })).toEqual({
      numeric: -12,
      direction: "down",
      indicator: "▼",
      formatted: "-12",
    });
  });

  it("formats zero and missing data neutrally", () => {
    expect(formatMetricTrend(0)).toEqual({
      numeric: 0,
      direction: "neutral",
      indicator: "",
      formatted: "0%",
    });
    expect(formatMetricTrend("N/A")).toEqual({
      numeric: null,
      direction: "neutral",
      indicator: "",
      formatted: "—",
    });
    expect(formatMetricTrend(null)).toEqual({
      numeric: null,
      direction: "neutral",
      indicator: "",
      formatted: "—",
    });
  });
});

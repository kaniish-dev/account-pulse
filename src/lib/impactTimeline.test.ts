import { describe, expect, it } from "vitest";
import { buildImpactTimeline, buildTaskLifecycleProjection } from "./impactTimeline";
import type { ScopeImplementationImpact } from "./scopeMaster";
import type { MonthPoint } from "./types";

const SAMPLE_HISTORY: MonthPoint[] = [
  { month: "2025-10", clicks: 9000 },
  { month: "2025-12", clicks: 10500 },
  { month: "2026-03", clicks: 12000 },
  { month: "2026-06", clicks: 14500 },
  { month: "2026-09", clicks: 17000 },
  { month: "2026-11", clicks: 19500 },
];

const SAMPLE_IMPS: ScopeImplementationImpact[] = [
  {
    id: "imp-1",
    clientId: "abcoffee",
    taskName: "Schema & Silo Interlinking",
    category: "Technical",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-01",
    seoDeliveredDate: "2026-11-05",
    clientImplementedDate: "2026-11-10",
    gscClicksPre: 1200,
    gscClicksPost: 1560,
    gscImprPre: 32000,
    gscImprPost: 41600,
    gaSessionsPre: 980,
    gaSessionsPost: 1290,
    daPre: 21,
    daPost: 23,
    drPre: 32,
    drPost: 35,
    notes: "Strong lift in non-branded clicks",
  },
];

describe("impactTimeline builder", () => {
  it("builds a 1-year timeline including pre-onboarding phase and implementation markers", () => {
    const res = buildImpactTimeline({
      history: SAMPLE_HISTORY,
      implementations: SAMPLE_IMPS,
      preset: "1y",
      onboardedAt: "2026-04-01",
      todayISO: "2026-12-15",
    });

    expect(res.points.some((p) => p.phase === "pre-onboarding")).toBe(true);
    expect(res.points.some((p) => p.phase === "post-impl")).toBe(true);
    expect(res.markers).toHaveLength(1);
    expect(res.markers[0].taskName).toBe("Schema & Silo Interlinking");
    expect(res.comparison14d.clicksDeltaPct).toBe(30);
    expect(res.comparison14d.impressionsDeltaPct).toBe(30);
    expect(res.bullets.some((b) => b.includes("Authority Movement: DA 21 → 23 · DR 32 → 35"))).toBe(true);
  });

  it("supports live daily GSC points and custom date ranges", () => {
    const liveDaily = [
      { date: "2026-11-01", clicks: 80, impressions: 1600, ctr: 5, position: 12 },
      { date: "2026-11-05", clicks: 90, impressions: 1700, ctr: 5.2, position: 11.8 },
      { date: "2026-11-12", clicks: 120, impressions: 2200, ctr: 5.4, position: 10.5 },
      { date: "2026-11-18", clicks: 140, impressions: 2500, ctr: 5.6, position: 9.8 },
    ];

    const res = buildImpactTimeline({
      history: SAMPLE_HISTORY,
      implementations: SAMPLE_IMPS,
      liveGscPoints: liveDaily,
      preset: "custom",
      customStart: "2026-11-01",
      customEnd: "2026-11-20",
      todayISO: "2026-12-15",
    });

    expect(res.sourceLabel).toBe("Live Google Search Console Daily API");
    expect(res.points).toHaveLength(4);
    expect(res.comparison14d.preClicks).toBe(170);
    expect(res.comparison14d.postClicks).toBe(260);
  });

  it("computes graphical task aging, client implementation status, and projected improvement", () => {
    const imps: ScopeImplementationImpact[] = [
      ...SAMPLE_IMPS,
      {
        id: "imp-2",
        clientId: "abcoffee",
        taskName: "Migration Checklist & Canonical Fixes",
        category: "Technical",
        discoveredBy: "SEO Team",
        discoveredDate: "2026-11-01",
        seoDeliveredDate: "2026-11-05",
        clientImplementedDate: null,
        gscClicksPre: 1200,
        gscClicksPost: null,
        gscImprPre: 32000,
        gscImprPost: null,
        gaSessionsPre: null,
        gaSessionsPost: null,
        daPre: null,
        daPost: null,
        drPre: null,
        drPost: null,
      },
    ];
    const lc = buildTaskLifecycleProjection(imps, SAMPLE_HISTORY, "2026-12-15");
    expect(lc.implementedCount).toBe(1);
    expect(lc.pendingCount).toBe(1);
    expect(lc.avgOpenDaysPending).toBe(40);
    expect(lc.items[0].clientImplemented).toBe(true);
    expect(lc.items[0].daysOpen).toBe(5);
    expect(lc.items[1].clientImplemented).toBe(false);
    expect(lc.items[1].daysOpen).toBe(40);
    expect(lc.totalUnlockableMonthlyClicks).toBeGreaterThan(0);
    expect(lc.projectedMonthlyWithPending).toBeGreaterThan(lc.monthlyBaselineClicks);
  });
});

import { describe, it, expect } from "vitest";
import { CLIENTS, MANAGERS } from "@/lib/data/seed";
import { computeClientView, computePortfolio, forecastClient, rankOpportunities } from "@/lib/engine";
import { getRolePermissions } from "@/lib/opsTypes";
import { computeScopeSummary } from "@/lib/scopeMaster";
import {
  COMMUNICATION_KPIS,
  COMMUNICATION_KRAS,
  RELATIONSHIP_KPIS,
  RELATIONSHIP_KRAS,
  RELATIONSHIP_VS_COMMUNICATION_BOUNDARIES,
  computeCommunicationMetrics,
  createDefaultCommunicationTracking,
} from "@/lib/healthFramework";

// Golden-master tests for the deterministic rules engine.
// The engine is pure (no I/O, no AI, no "now"), so the seed clients must always
// produce the same bands, actions and forecasts. A change here is a real regression.
describe("engine golden master", () => {
  const portfolio = computePortfolio(CLIENTS, MANAGERS);
  const byId = Object.fromEntries(portfolio.views.map((v) => [v.client.id, v]));

  it("has the five seed clients", () => {
    expect(portfolio.views).toHaveLength(5);
  });

  it("splits the book 3 green / 1 amber / 1 red", () => {
    expect(portfolio.counts).toEqual({ green: 3, amber: 1, red: 1 });
  });

  it("assigns the expected health band per client", () => {
    const expected: Record<string, string> = {
      abcoffee: "green",
      vipshaadi: "green",
      happyco: "amber",
      costseg: "red",
      lakeview: "green",
    };
    for (const [id, band] of Object.entries(expected)) {
      expect(byId[id].health.band, id).toBe(band);
    }
  });

  it("recommends the expected action per client", () => {
    const expected: Record<string, string> = {
      abcoffee: "expand",
      vipshaadi: "convert",
      happyco: "wins",
      costseg: "rescue",
      lakeview: "expand",
    };
    for (const [id, kind] of Object.entries(expected)) {
      expect(byId[id].recommendation.kind, id).toBe(kind);
    }
  });

  it("detects drift on Cost Segregation and flags the forecast range unreliable", () => {
    const f = forecastClient(byId.costseg.client);
    expect(f.driftDetected).toBe(true);
    expect(f.driftMonth).not.toBeNull();
    expect(f.reliable).toBe(false);
  });

  it("gives every client a non-empty action label and a valid draft kind", () => {
    for (const v of portfolio.views) {
      expect(v.recommendation.label.length).toBeGreaterThan(0);
      expect(["rescue", "wins", "pitch", "scope"]).toContain(v.recommendation.draftKind);
    }
  });

  it("produces sane portfolio KPIs", () => {
    expect(portfolio.retainerAtRisk).toBeGreaterThan(0);
    expect(portfolio.outOfScopeRequests).toBeGreaterThanOrEqual(0);
    expect(portfolio.overDeliveredClients).toBeGreaterThanOrEqual(0);
    expect(portfolio.expansionReady).toBeGreaterThanOrEqual(0);
  });

  it("is deterministic (same input, same forecast)", () => {
    expect(forecastClient(byId.abcoffee.client)).toEqual(forecastClient(byId.abcoffee.client));
  });

  it("matches the committed golden snapshot", () => {
    const projection = portfolio.views
      .map((v) => ({
        id: v.client.id,
        band: v.health.band,
        score: v.health.score,
        action: v.recommendation.kind,
        draft: v.recommendation.draftKind,
        usedPct: Math.round(v.workload.usedPct * 100),
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    expect(projection).toMatchSnapshot();
  });

  it("judges workload strictly by scope deliverables and ignores hours", () => {
    const scopeSummary = computeScopeSummary(
      [
        {
          id: "t1",
          clientId: "abcoffee",
          activityId: "seo-new-blog-content",
          period: "2026-12",
          cadence: "Monthly",
          service: "SEO",
          linkedServices: ["SEO"],
          separatelyContracted: false,
          category: "Content",
          activityName: "New blog content",
          unit: "blogs",
          plannedQuantity: 10,
          completedQuantity: 13,
          owner: "Anadi",
          dueDate: "2026-12-20",
          priority: "Medium",
          status: "Completed",
          notes: "",
          liveUrls: [],
          comments: [],
          history: [],
        },
      ],
      "2026-12-18"
    );

    const viewWithHighHours = computeClientView(
      { ...byId.abcoffee.client, plannedHours: 10, hoursUsed: 99 },
      scopeSummary
    );
    const viewWithLowHours = computeClientView(
      { ...byId.abcoffee.client, plannedHours: 100, hoursUsed: 1 },
      scopeSummary
    );

    expect(viewWithHighHours.workload.deliveryStatus).toBe("over");
    expect(viewWithHighHours.workload.plannedUnits).toBe(10);
    expect(viewWithHighHours.workload.deliveredUnits).toBe(13);
    expect(viewWithHighHours.workload.overPlan).toBe(true);
    expect(viewWithHighHours.workload.usedPct).toBeCloseTo(1.3, 2);
    expect(viewWithHighHours.workload).toEqual(viewWithLowHours.workload);
  });

  it("enriches upsell & cross-sell plans with performance triggers and competitor benchmarks", () => {
    const { scheduled } = rankOpportunities(CLIENTS, portfolio.bands, MANAGERS, {
      abcoffee: {
        competitors: [
          {
            id: "comp1",
            clientId: "abcoffee",
            domain: "bluorng.com",
            dr: 52,
            estOrganicTraffic: 120000,
            referringDomains: 1800,
            visibilityChangePct: 18,
            source: "Ahrefs Manual Export",
            capturedAt: "2026-12-18",
          },
        ],
        authority: {
          da: 28,
          dr: 26,
          spamScore: 2,
          referringDomains: 240,
          pageSpeedMobile: 78,
          pageSpeedDesktop: 92,
        },
      },
    });

    const abOpps = scheduled.filter((o) => o.clientId === "abcoffee");
    expect(abOpps.length).toBeGreaterThan(0);
    const top = abOpps[0];
    expect(["Upsell", "Cross-Sell"]).toContain(top.opportunityKind);
    expect(top.currentState.length).toBeGreaterThan(0);
    expect(top.recommendedPlan.length).toBeGreaterThan(0);
    expect(top.performanceTrigger.length).toBeGreaterThan(0);
    expect(top.competitorSignals.some((s) => s.includes("bluorng.com"))).toBe(true);
    expect(top.retainerLiftPct).toBeGreaterThan(0);
    expect(top.expectedLiftPct).toBeGreaterThan(0);
  });

  it("restricts retainer visibility to authorized leadership and manager roles only", () => {
    const allowed = [
      "Founder",
      "Super Administrator",
      "Management / Manager",
      "Finance / Authorized Management",
      "BGO",
      "Account Manager",
      "Client Manager",
      "Execution Team Manager",
    ] as const;
    const restricted = [
      "SEO/GEO Team Lead",
      "SEO Execution",
      "Content Team",
      "Outreach",
      "Backlink",
      "Read-only Viewer",
    ] as const;

    for (const r of allowed) {
      expect(getRolePermissions(r).canViewRetainer, r).toBe(true);
    }
    for (const r of restricted) {
      expect(getRolePermissions(r).canViewRetainer, r).toBe(false);
    }
  });

  it("computes communication SLA formulas and separates Relationship vs Communication tasks cleanly", () => {
    const tracking = {
      ...createDefaultCommunicationTracking(90),
      queriesTotal: 20,
      queriesAcknowledgedInSla: 19,
      queriesResolvedInSla: 18,
      followUpsDue: 10,
      followUpsOnTime: 8,
      actionsDue: 10,
      actionsClosedOnTime: 9,
      reportsDue: 4,
      reportsSharedOnTime: 4,
    };

    const metrics = computeCommunicationMetrics(tracking);
    expect(metrics.ackSlaPct).toBe(95);
    expect(metrics.responseSlaPct).toBe(90);
    expect(metrics.followUpCompliancePct).toBe(80);
    expect(metrics.actionItemClosurePct).toBe(90);
    expect(metrics.reportingTimelinessPct).toBe(100);
    expect(metrics.compositeScore).toBe(90);

    expect(RELATIONSHIP_KPIS).toHaveLength(10);
    expect(RELATIONSHIP_KRAS).toHaveLength(8);
    expect(COMMUNICATION_KPIS).toHaveLength(7);
    expect(COMMUNICATION_KRAS).toHaveLength(13);
    expect(RELATIONSHIP_VS_COMMUNICATION_BOUNDARIES).toHaveLength(15);
  });
});

import { describe, it, expect } from "vitest";
import { CLIENTS, MANAGERS } from "@/lib/data/seed";
import { computePortfolio, forecastClient } from "@/lib/engine";

// Golden-master tests for the deterministic rules engine.
// The engine is pure (no I/O, no AI, no "now"), so the seed clients must always
// produce the same bands, actions and forecasts. A change here is a real regression.
describe("engine golden master", () => {
  const portfolio = computePortfolio(CLIENTS, MANAGERS);
  const byId = Object.fromEntries(portfolio.views.map((v) => [v.client.id, v]));

  it("has the twelve seed clients", () => {
    expect(portfolio.views).toHaveLength(12);
  });

  it("splits the book 6 green / 3 amber / 3 red", () => {
    expect(portfolio.counts).toEqual({ green: 6, amber: 3, red: 3 });
  });

  it("assigns the expected health band per client", () => {
    const expected: Record<string, string> = {
      aurora: "green",
      bloom: "green",
      pawprint: "green",
      vertex: "amber",
      meridian: "amber",
      kestrel: "red",
      northwind: "red",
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
      aurora: "expand",
      bloom: "expand",
      pawprint: "convert",
      vertex: "wins",
      meridian: "wins-scope",
      kestrel: "rescue",
      northwind: "escalate",
      abcoffee: "expand",
      vipshaadi: "convert",
      happyco: "wins-scope",
      costseg: "rescue",
      lakeview: "expand",
    };
    for (const [id, kind] of Object.entries(expected)) {
      expect(byId[id].recommendation.kind, id).toBe(kind);
    }
  });

  it("detects drift on Kestrel and flags the forecast range unreliable", () => {
    const f = forecastClient(byId.kestrel.client);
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
    expect(portfolio.unpaidHours).toBeGreaterThanOrEqual(0);
    expect(portfolio.expansionReady).toBeGreaterThanOrEqual(0);
  });

  it("is deterministic (same input, same forecast)", () => {
    expect(forecastClient(byId.aurora.client)).toEqual(forecastClient(byId.aurora.client));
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
});

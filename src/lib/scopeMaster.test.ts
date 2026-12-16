import { describe, expect, it } from "vitest";
import {
  DEFAULT_ACTIVITY_MASTER,
  computeScopeSummary,
  type ScopePlanItem,
} from "./scopeMaster";
import { roleCan, validateQuantities } from "./scopeStore";

function makeItem(overrides: Partial<ScopePlanItem>): ScopePlanItem {
  return {
    id: "test-1",
    clientId: "client-a",
    activityId: "seo-new-blog-content",
    service: "SEO",
    linkedServices: ["SEO"],
    separatelyContracted: false,
    category: "Content",
    activityName: "New blog content",
    plannedQuantity: null,
    completedQuantity: null,
    unit: "blogs",
    period: "2026-12",
    cadence: "Monthly",
    owner: "Priya Nair",
    dueDate: "2026-12-20",
    priority: "Medium",
    status: "Not Started",
    notes: "",
    liveUrls: [],
    comments: [],
    history: [],
    ...overrides,
  };
}

describe("Digital Marketing Scope Master", () => {
  it("covers SEO, GEO, ASO, GMB, and REDDIT modules in the master catalogue", () => {
    const services = new Set(DEFAULT_ACTIVITY_MASTER.map((a) => a.service));
    expect(services).toEqual(new Set(["SEO", "GEO", "ASO", "GMB", "REDDIT"]));
    expect(DEFAULT_ACTIVITY_MASTER.length).toBeGreaterThanOrEqual(50);
  });

  it("treats missing targets as null (N/A), never zero", () => {
    const items = [makeItem({ plannedQuantity: null, completedQuantity: 2, status: "In Progress" })];
    const summary = computeScopeSummary(items, "2026-12-15");
    expect(summary.plannedTotal).toBeNull();
    expect(summary.completionRatePct).toBeNull();
  });

  it("counts shared SEO+GEO deliverables once in combined totals unless separately contracted", () => {
    const shared = makeItem({
      id: "shared-1",
      service: "GEO",
      linkedServices: ["SEO", "GEO"],
      separatelyContracted: false,
      plannedQuantity: 4,
      completedQuantity: 4,
      status: "Completed",
    });
    const summaryOnce = computeScopeSummary([shared], "2026-12-15");
    expect(summaryOnce.plannedTotal).toBe(4);
    expect(summaryOnce.completedTotal).toBe(4);
    expect(summaryOnce.sharedDedupedCount).toBe(1);
    expect(summaryOnce.byService.SEO.items).toBe(1);
    expect(summaryOnce.byService.GEO.items).toBe(1);

    const separate = { ...shared, separatelyContracted: true };
    const summarySeparate = computeScopeSummary([separate], "2026-12-15");
    expect(summarySeparate.plannedTotal).toBe(8);
    expect(summarySeparate.completedTotal).toBe(8);
  });

  it("excludes Completed and Not Applicable items from overdue count", () => {
    const items = [
      makeItem({ id: "1", dueDate: "2026-12-10", status: "In Progress" }),
      makeItem({ id: "2", dueDate: "2026-12-10", status: "Completed" }),
      makeItem({ id: "3", dueDate: "2026-12-10", status: "Not Applicable" }),
    ];
    const summary = computeScopeSummary(items, "2026-12-15");
    expect(summary.overdueCount).toBe(1);
    expect(summary.totalItems).toBe(2);
  });

  it("validates quantities and role permissions", () => {
    expect(validateQuantities(null, null)).toBeNull();
    expect(validateQuantities(5, 0)).toBeNull();
    expect(validateQuantities(-1, 0)).not.toBeNull();
    expect(validateQuantities(5, -2)).not.toBeNull();

    expect(roleCan("admin", "catalogue")).toBe(true);
    expect(roleCan("team", "catalogue")).toBe(false);
    expect(roleCan("team", "execute")).toBe(true);
    expect(roleCan("client", "execute")).toBe(false);
  });
});

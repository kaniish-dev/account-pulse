import { describe, expect, it } from "vitest";
import {
  getClientDomain,
  mergeUniqueDomains,
  normalizeDomain,
  parseCompetitorDomains,
} from "./domains";
import { buildNewClient, sanitizeClientPatch } from "./clientInput";

describe("domains helpers", () => {
  it("normalizes URLs and domains cleanly", () => {
    expect(normalizeDomain("https://abcoffee.in/")).toBe("abcoffee.in");
    expect(normalizeDomain("  HTTP://WWW.Example.COM/blog?x=1  ")).toBe("www.example.com");
    expect(normalizeDomain("invalid")).toBe("");
    expect(normalizeDomain("has space.com")).toBe("");
  });

  it("parses comma/space/newline-separated competitor lists without limits or duplicates", () => {
    const parsed = parseCompetitorDomains(
      "https://ahrefs.com, semrush.com; moz.com\nAHREFS.COM/blog majestic.com"
    );
    expect(parsed).toEqual(["ahrefs.com", "semrush.com", "moz.com", "majestic.com"]);
  });

  it("merges incoming competitor domains onto an existing list while preserving order", () => {
    expect(
      mergeUniqueDomains(["a.com", "b.com"], ["https://B.COM/", "c.com", "d.com", "e.com"])
    ).toEqual(["a.com", "b.com", "c.com", "d.com", "e.com"]);
  });

  it("resolves client domain from explicit domain first, then GSC URL", () => {
    expect(getClientDomain({ domain: "https://custom.io/app", dataSources: { ga4: null, gsc: "https://old.io/", sheet: null } })).toBe("custom.io");
    expect(getClientDomain({ dataSources: { ga4: null, gsc: "https://abcoffee.in/", sheet: null } })).toBe("abcoffee.in");
    expect(getClientDomain({ dataSources: { ga4: null, gsc: null, sheet: null } })).toBe("");
  });
});

describe("clientInput sanitization", () => {
  it("normalizes domain and unlimited competitors on create and patch", () => {
    const created = buildNewClient("acme", {
      name: " Acme Corp ",
      domain: "https://acme.com/pricing",
      competitors: ["comp1.com", "https://COMP2.com/about", "comp1.com", "comp3.io"],
      currency: "USD",
    });
    expect(created.name).toBe("Acme Corp");
    expect(created.domain).toBe("acme.com");
    expect(created.competitors).toEqual(["comp1.com", "comp2.com", "comp3.io"]);
    expect(created.currency).toBe("USD");

    const patch = sanitizeClientPatch({
      domain: "",
      competitors: ["x.com", "y.com", "z.com"],
      retainer: 5000,
    });
    expect(patch.domain).toBeUndefined();
    expect(patch.competitors).toEqual(["x.com", "y.com", "z.com"]);
    expect(patch.retainer).toBe(5000);
  });
});

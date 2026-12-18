import type { Client, HealthResult, HealthParam, Band, ForecastResult } from "../types";

function band(score: number): Band {
  if (score >= 75) return "green";
  if (score >= 55) return "amber";
  return "red";
}

/** Performance: clicks vs target over the last 3 months. ≤60% of target → 0. */
export function performanceScore(client: Client, forecast?: ForecastResult): number {
  const last3 = client.history.slice(-3);
  const ratios = last3.map((p) => (client.monthlyTarget > 0 ? p.clicks / client.monthlyTarget : 0));
  const r = ratios.reduce((a, b) => a + b, 0) / (ratios.length || 1);
  // Map ratio 0.6 → 0, 1.1 → 100 (capped). Below 0.6 scores 0.
  let score = ((r - 0.6) / (1.1 - 0.6)) * 100;
  score = Math.max(0, Math.min(100, score));
  // Penalty: the whole forecast range sits below next month's target.
  if (forecast && forecast.upper < client.monthlyTarget) score = Math.max(0, score - 10);
  return Math.round(score);
}

/** Delivery: delivered vs contracted across bought services. */
export function deliveryScore(client: Client): number {
  const bought = client.services.filter((s) => s.contracted > 0);
  if (bought.length === 0) return 100;
  const ratios = bought.map((s) => Math.min(1, s.delivered / s.contracted));
  const r = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  return Math.round(r * 100);
}

export function computeHealth(
  client: Client,
  forecast?: ForecastResult,
  scopeDeliveryPct?: number | null
): HealthResult {
  // No history yet (just onboarded) → performance is a missing input, not a zero.
  const perf = client.history.length > 0 ? performanceScore(client, forecast) : null;
  const hasScopeDelivery = scopeDeliveryPct !== undefined && scopeDeliveryPct !== null;
  const del = hasScopeDelivery
    ? Math.round(Math.max(0, Math.min(100, scopeDeliveryPct)))
    : deliveryScore(client);

  const defs: { key: string; label: string; weight: number; score: number | null; note?: string }[] = [
    { key: "performance", label: "Performance", weight: 30, score: perf, note: "Clicks vs target, last 3 months" },
    { key: "relationship", label: "Relationship", weight: 25, score: client.manager.relationship, note: "Account-manager reading" },
    {
      key: "delivery",
      label: "Delivery",
      weight: 20,
      score: del,
      note: hasScopeDelivery ? "Monthly Scope deliverables completed" : "Delivered vs contracted",
    },
    { key: "communication", label: "Communication", weight: 15, score: client.manager.communication, note: "Account-manager reading" },
    { key: "commercial", label: "Commercial", weight: 10, score: client.manager.commercial, note: "Account-manager reading" },
  ];

  const present = defs.filter((d) => d.score !== null);
  const missing = defs.filter((d) => d.score === null).map((d) => d.label);
  const totalWeight = present.reduce((a, d) => a + d.weight, 0) || 1;

  const params: HealthParam[] = defs.map((d) => ({
    key: d.key,
    label: d.label,
    weight: d.weight,
    score: d.score,
    effectiveWeight: d.score === null ? 0 : Math.round((d.weight / totalWeight) * 100),
    note: d.note,
  }));

  const score = Math.round(
    present.reduce((a, d) => a + (d.score as number) * (d.weight / totalWeight), 0)
  );
  const b = band(score);

  // Human-readable reason: lead with the weakest weighted contributor.
  const weakest = [...present].sort(
    (a, z) => (a.score as number) * a.weight - (z.score as number) * z.weight
  )[0];
  const strongest = [...present].sort(
    (a, z) => (z.score as number) * z.weight - (a.score as number) * a.weight
  )[0];

  let reason: string;
  if (b === "red") {
    reason = `At risk — ${weakest.label.toLowerCase()} is dragging the score down (${weakest.score}/100).`;
  } else if (b === "amber") {
    reason = `Stable but watch ${weakest.label.toLowerCase()} (${weakest.score}/100).`;
  } else {
    reason = `Healthy — ${strongest.label.toLowerCase()} leading (${strongest.score}/100).`;
  }
  if (missing.length) reason += ` ${missing.length} input missing, weights rescaled.`;

  return { score, band: b, params, missing, reason };
}

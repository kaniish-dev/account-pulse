import type { Client, Gap, Opportunity, Band, AccountManager } from "../types";
import { serviceLabel } from "../services";

/** Split every service into an adoption gap (expansion) or a delivery gap (under-delivery). */
export function computeGaps(client: Client): Gap[] {
  return client.services.map((s) => {
    const adoption = Math.max(0, s.expected - s.contracted);
    const delivery = Math.max(0, s.contracted - s.delivered);
    let kind: Gap["kind"] = "none";
    let gap = 0;
    // A delivery gap takes precedence: we never pitch more of something we are behind on.
    if (delivery > 0) {
      kind = "delivery";
      gap = delivery;
    } else if (adoption > 0) {
      kind = "adoption";
      gap = adoption;
    }
    return {
      key: s.key,
      label: serviceLabel(s.key),
      kind,
      gap,
      contracted: s.contracted,
      delivered: s.delivered,
      expected: s.expected,
    };
  });
}

/** Acceptance probability — the rule-based points model from the Method. */
export function acceptanceProbability(
  client: Client,
  serviceKey: Client["services"][number]["key"],
  band: Band
): { prob: number; reasons: string[] } {
  const svc = client.services.find((s) => s.key === serviceKey)!;
  let p = 15;
  const reasons: string[] = [];

  if (band === "green") {
    p += 20;
    reasons.push("Healthy account (Green band)");
  } else if (band === "amber") {
    p += 5;
    reasons.push("Watchlist account (Amber band)");
  }

  if (svc.evidence === "strong") {
    p += 20;
    reasons.push(svc.evidenceNote ?? "Strong audit & visibility evidence");
  } else if (svc.evidence === "moderate") {
    p += 10;
    reasons.push(svc.evidenceNote ?? "Moderate opportunity evidence");
  }

  if (svc.asks >= 3) {
    p += 25;
    reasons.push(`Client requested ${svc.asks}× recently`);
  } else if (svc.asks >= 1) {
    p += 10;
    reasons.push(`Client requested ${svc.asks}× recently`);
  }

  if (svc.contracted > 0) {
    p += 10;
    reasons.push("Existing active service");
  }

  if (reasons.length === 0) {
    reasons.push("Identified service scope gap");
  }

  p = Math.max(5, Math.min(85, p));
  return { prob: p / 100, reasons };
}

/** Build every candidate opportunity for a client (before the AM free-hours fit). */
export function clientOpportunities(client: Client, band: Band): Opportunity[] {
  const gaps = computeGaps(client);
  const out: Opportunity[] = [];

  for (const svc of client.services) {
    const gap = gaps.find((g) => g.key === svc.key)!;
    const adoptionGap = Math.max(0, svc.expected - svc.contracted);
    const deliveryGap = Math.max(0, svc.contracted - svc.delivered);
    if (adoptionGap <= 0) continue; // only a real adoption gap is an opportunity

    const { prob, reasons } = acceptanceProbability(client, svc.key, band);
    const monthlyPrice = svc.pricePerUnit * adoptionGap;
    const expectedValue = monthlyPrice * prob;

    let blocked = false;
    let blockReason: string | undefined;
    if (band === "red") {
      blocked = true;
      blockReason = "Red client — fix first, pitch later";
    } else if (deliveryGap > 0) {
      blocked = true;
      blockReason = "Delivery gap on this service — under-delivery is never pitched as an upsell";
    } else if (band === "amber") {
      blocked = true;
      blockReason = "Amber client — hold until value has been shown";
    }

    out.push({
      clientId: client.id,
      clientName: client.name,
      accountManager: client.accountManager,
      currency: client.currency ?? "USD",
      service: svc.key,
      serviceLabel: serviceLabel(svc.key),
      gapUnits: adoptionGap,
      monthlyPrice,
      expectedValue,
      acceptance: prob,
      acceptanceReasons: reasons,
      pitchHours: svc.pitchHours,
      evPerHour: svc.pitchHours > 0 ? expectedValue / svc.pitchHours : expectedValue,
      blocked,
      blockReason,
      alreadyBuys: svc.contracted > 0,
    });
  }

  // Strongest first (by expected value per pitch hour).
  return out.sort((a, b) => b.evPerHour - a.evPerHour);
}

/**
 * Portfolio ranking: eligible pitches in EV-per-hour order, ONE per client,
 * taken until each account manager's free hours run out.
 */
export function rankOpportunities(
  clients: Client[],
  bands: Record<string, Band>,
  managers: AccountManager[]
): { scheduled: Opportunity[]; all: Opportunity[] } {
  const all: Opportunity[] = [];
  const bestPerClient = new Map<string, Opportunity>();

  for (const c of clients) {
    const ops = clientOpportunities(c, bands[c.id]);
    all.push(...ops);
    const eligible = ops.filter((o) => !o.blocked);
    if (eligible.length) bestPerClient.set(c.id, eligible[0]); // one per client
  }

  const candidates = Array.from(bestPerClient.values()).sort((a, b) => b.evPerHour - a.evPerHour);

  const freeByManager = new Map<string, number>();
  managers.forEach((m) => freeByManager.set(m.name, m.freeHours));

  const scheduled: Opportunity[] = [];
  for (const o of candidates) {
    const free = freeByManager.get(o.accountManager) ?? 0;
    if (free >= o.pitchHours) {
      scheduled.push(o);
      freeByManager.set(o.accountManager, free - o.pitchHours);
    }
  }

  all.sort((a, b) => b.evPerHour - a.evPerHour);
  return { scheduled, all };
}

import type {
  Client,
  Gap,
  Opportunity,
  Band,
  AccountManager,
  ServiceKey,
  ClientService,
} from "../types";
import type { ClientAuthoritySnapshot, CompetitorBenchmark } from "../opsTypes";
import type { KeywordProjectionInput } from "../keywordForecast";
import type { ScopeSummary } from "../scopeMaster";
import { serviceLabel } from "../services";
import { DEFAULT_PRICE } from "../serviceDefaults";
import { toUSD } from "../money";
import { computeClicksTrendPct, computeTargetDeltaPct } from "../trends";

export interface OpportunityContext {
  competitors?: CompetitorBenchmark[];
  authority?: ClientAuthoritySnapshot | null;
  keywords?: KeywordProjectionInput[];
  scopeSummary?: ScopeSummary;
}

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

function buildPerformanceSummary(
  client: Client,
  scopeSummary?: ScopeSummary
): { trigger: string; hasMomentum: boolean } {
  const targetDelta = computeTargetDeltaPct(client.history, client.monthlyTarget);
  const momDelta = computeClicksTrendPct(client.history);
  const parts: string[] = [];

  if (targetDelta !== null) {
    parts.push(
      `${targetDelta >= 0 ? "+" : ""}${targetDelta.toFixed(1)}% vs click target (${client.monthlyTarget.toLocaleString()}/mo)`
    );
  }
  if (momDelta !== null) {
    parts.push(`${momDelta >= 0 ? "+" : ""}${momDelta.toFixed(1)}% MoM trend`);
  }
  if (scopeSummary && scopeSummary.deliveryHealthPct !== null) {
    parts.push(
      `Scope delivery ${scopeSummary.deliveryHealthPct}% (${scopeSummary.completedTotal}/${scopeSummary.plannedTotal ?? "—"} units)`
    );
  }

  const hasMomentum =
    (targetDelta !== null && targetDelta >= 10) || (momDelta !== null && momDelta >= 5);

  return {
    trigger:
      parts.join(" · ") || "Baseline account performance — review traffic and scope momentum",
    hasMomentum,
  };
}

function buildCompetitorSignals(
  client: Client,
  serviceKey: ServiceKey,
  ctx?: OpportunityContext
): { signals: string[]; hasGap: boolean } {
  const signals: string[] = [];
  const benchmarks = ctx?.competitors ?? [];
  const domainNames =
    benchmarks.length > 0
      ? benchmarks.map((b) => b.domain)
      : client.competitors ?? [];

  if (domainNames.length > 0) {
    signals.push(
      `Tracked competitors (${domainNames.length}): ${domainNames.slice(0, 4).join(", ")}`
    );
  }

  const withDr = benchmarks.filter((b) => b.dr !== null);
  const avgCompDr =
    withDr.length > 0
      ? Math.round(withDr.reduce((s, b) => s + (b.dr ?? 0), 0) / withDr.length)
      : null;
  const clientDr = ctx?.authority?.dr ?? null;

  if (avgCompDr !== null && clientDr !== null) {
    const gap = avgCompDr - clientDr;
    if (gap > 0) {
      signals.push(
        `Competitor avg DR ${avgCompDr} vs client DR ${clientDr} (-${gap} DR authority gap)`
      );
    } else {
      signals.push(`Client DR ${clientDr} leads competitor avg DR ${avgCompDr}`);
    }
  } else if (avgCompDr !== null) {
    signals.push(`Competitor benchmark avg DR ${avgCompDr}`);
  }

  const withTraffic = benchmarks.filter((b) => b.estOrganicTraffic !== null);
  if (withTraffic.length > 0) {
    const maxComp = [...withTraffic].sort(
      (a, b) => (b.estOrganicTraffic ?? 0) - (a.estOrganicTraffic ?? 0)
    )[0];
    signals.push(
      `Top competitor organic traffic: ${maxComp.domain} (~${maxComp.estOrganicTraffic?.toLocaleString()}/mo)`
    );
  }

  const growingComps = benchmarks.filter(
    (b) => b.visibilityChangePct !== null && b.visibilityChangePct > 0
  );
  if (growingComps.length > 0) {
    signals.push(
      `${growingComps.length} competitor(s) gaining visibility (${growingComps
        .map((c) => `${c.domain} +${c.visibilityChangePct}%`)
        .slice(0, 2)
        .join(", ")})`
    );
  }

  const aiKwCount = (ctx?.keywords ?? []).filter((k) => k.hasAiOverview).length;
  if (serviceKey === "aisearch" && aiKwCount > 0) {
    signals.push(`${aiKwCount} tracked keyword(s) already trigger AI Overviews`);
  }
  if (serviceKey === "aisearch" && domainNames.length > 0 && aiKwCount === 0) {
    signals.push(
      `Benchmark LLM/AIO citation share & Radar37 prompt visibility against ${domainNames.slice(0, 2).join(", ")}`
    );
  }
  if (serviceKey === "gmb" && domainNames.length > 0) {
    signals.push(
      `Capture Google Map Pack, hyper-local queries & GBP reviews vs ${domainNames.slice(0, 2).join(", ")}`
    );
  }
  if (serviceKey === "aso" && domainNames.length > 0) {
    signals.push(
      `Defend branded & category app store installs against ${domainNames.slice(0, 2).join(", ")}`
    );
  }

  const hasGap =
    domainNames.length > 0 &&
    ((avgCompDr !== null && clientDr !== null && avgCompDr > clientDr) ||
      growingComps.length > 0 ||
      aiKwCount > 0 ||
      serviceKey === "aisearch" ||
      serviceKey === "gmb" ||
      serviceKey === "aso" ||
      serviceKey === "digitalpr" ||
      serviceKey === "offpage");

  return { signals, hasGap };
}

function buildRecommendedPlan(
  svc: ClientService,
  gapUnits: number,
  compNames: string[]
): string {
  const compRef = compNames.length > 0 ? ` vs ${compNames.slice(0, 2).join(" & ")}` : "";
  switch (svc.key) {
    case "aisearch":
      return `Pitch +${gapUnits} LLMs, AI Overviews & AI KPIs (GEO) package(s)/mo: prompt research, LLM citations (ChatGPT/Perplexity), AI Overview capture & Radar37 tracking${compRef}.`;
    case "gmb":
      return `Pitch +${gapUnits} Google Business Profile (GMB) package(s)/mo: GBP audit, hyper-local keyword optimization, weekly posts/images, citations & local PR${compRef}.`;
    case "aso":
      return `Pitch +${gapUnits} App Store Optimization (ASO) package(s)/mo: Play Store / App Store metadata, keyword ranking sprints, ratings/review velocity & conversion assets${compRef}.`;
    case "digitalpr":
      return `Add +${gapUnits} Digital PR placement(s)/mo to build brand mentions & close authority gap${compRef}.`;
    case "cro":
      return `Add +${gapUnits} CRO / Landing Page sprint(s)/mo (CTA, funnel & conversion optimization) on top-performing traffic pages.`;
    case "content":
      return `Scale content strategy & blog/pillar production by +${gapUnits} unit(s)/mo to capture non-branded demand${compRef}.`;
    case "offpage":
      return `Expand contextual backlinks & guest posts by +${gapUnits} unit(s)/mo to defend rankings${compRef}.`;
    case "technical":
      return `Add +${gapUnits} ongoing technical SEO & schema optimization unit(s)/mo.`;
    case "local":
      return `Expand GMB / hyper-local SEO by +${gapUnits} unit(s)/mo (local posts, hyper-local keywords & citations).`;
  }
}

/** Acceptance probability — rule-based points model including performance & competitor signals. */
export function acceptanceProbability(
  client: Client,
  serviceKey: ServiceKey,
  band: Band,
  ctx?: OpportunityContext
): { prob: number; reasons: string[] } {
  const svc = client.services.find((s) => s.key === serviceKey);
  let p = 15;
  const reasons: string[] = [];

  if (band === "green") {
    p += 20;
    reasons.push("Healthy account (Green band)");
  } else if (band === "amber") {
    p += 5;
    reasons.push("Watchlist account (Amber band)");
  }

  if (svc?.evidence === "strong") {
    p += 20;
    reasons.push(svc.evidenceNote ?? "Strong audit & visibility evidence");
  } else if (svc?.evidence === "moderate") {
    p += 10;
    reasons.push(svc.evidenceNote ?? "Moderate opportunity evidence");
  }

  if ((svc?.asks ?? 0) >= 3) {
    p += 25;
    reasons.push(`Client requested ${svc?.asks}× recently`);
  } else if ((svc?.asks ?? 0) >= 1) {
    p += 10;
    reasons.push(`Client requested ${svc?.asks}× recently`);
  }

  if ((svc?.contracted ?? 0) > 0) {
    p += 10;
    reasons.push("Existing active service (Upsell)");
  }

  const perf = buildPerformanceSummary(client, ctx?.scopeSummary);
  if (perf.hasMomentum) {
    p += 10;
    reasons.push(`Strong organic performance momentum (${perf.trigger})`);
  }

  const comp = buildCompetitorSignals(client, serviceKey, ctx);
  if (comp.hasGap) {
    p += 10;
    reasons.push(comp.signals[0] || "Competitor SERP & authority gap identified");
  }

  if (reasons.length === 0) {
    reasons.push("Identified service scope gap");
  }

  p = Math.max(5, Math.min(90, p));
  return { prob: p / 100, reasons };
}

/** Build every candidate Upsell & Cross-Sell opportunity for a client (no hours dependency). */
export function clientOpportunities(
  client: Client,
  band: Band,
  ctx?: OpportunityContext
): Opportunity[] {
  const out: Opportunity[] = [];
  const perf = buildPerformanceSummary(client, ctx?.scopeSummary);
  const compNames = (ctx?.competitors ?? []).map((b) => b.domain).length
    ? (ctx?.competitors ?? []).map((b) => b.domain)
    : client.competitors ?? [];

  const candidateServices: ClientService[] = [...client.services];

  // Auto-surface performance + competitor cross-sell opportunities (including GMB, ASO, and LLMs/AIO/AI KPIs)
  const existingKeys = new Set(candidateServices.map((s) => s.key));
  const hasAnyCompetitor = compNames.length > 0;
  if (perf.hasMomentum && !existingKeys.has("cro")) {
    candidateServices.push({
      key: "cro",
      contracted: 0,
      delivered: 0,
      expected: 1,
      pricePerUnit: DEFAULT_PRICE.cro,
      evidence: "moderate",
      asks: 0,
      evidenceNote: `Traffic is outperforming target (${perf.trigger}) — ideal window to pitch CRO & funnel conversion.`,
    });
  }
  if (!existingKeys.has("aisearch")) {
    candidateServices.push({
      key: "aisearch",
      contracted: 0,
      delivered: 0,
      expected: 1,
      pricePerUnit: DEFAULT_PRICE.aisearch,
      evidence: hasAnyCompetitor ? "moderate" : "weak",
      asks: 0,
      evidenceNote: `Pitch LLMs, AI Overviews & AI KPI tracking (${hasAnyCompetitor ? `closing AI answer visibility gap vs ${compNames.slice(0, 2).join(", ")}` : "capturing ChatGPT/Perplexity & AIO share"}).`,
    });
  }
  if (!existingKeys.has("gmb")) {
    candidateServices.push({
      key: "gmb",
      contracted: 0,
      delivered: 0,
      expected: 1,
      pricePerUnit: DEFAULT_PRICE.gmb,
      evidence: hasAnyCompetitor ? "moderate" : "weak",
      asks: 0,
      evidenceNote: `Pitch Google Business Profile (GMB) listing optimization, hyper-local keywords, Map Pack citations & review growth.`,
    });
  }
  if (!existingKeys.has("aso")) {
    candidateServices.push({
      key: "aso",
      contracted: 0,
      delivered: 0,
      expected: 1,
      pricePerUnit: DEFAULT_PRICE.aso,
      evidence: "weak",
      asks: 0,
      evidenceNote: `Cross-sell App Store Optimization (ASO) for mobile app store discoverability, creative conversion & review defense.`,
    });
  }
  if (hasAnyCompetitor && !existingKeys.has("digitalpr") && (ctx?.authority?.dr ?? 99) < 40) {
    candidateServices.push({
      key: "digitalpr",
      contracted: 0,
      delivered: 0,
      expected: 2,
      pricePerUnit: DEFAULT_PRICE.digitalpr,
      evidence: "moderate",
      asks: 0,
      evidenceNote: `Tracked competitors (${compNames.slice(0, 3).join(", ")}) require higher authority & brand PR velocity.`,
    });
  }

  for (const svc of candidateServices) {
    const adoptionGap = Math.max(0, svc.expected - svc.contracted);
    const deliveryGap = Math.max(0, svc.contracted - svc.delivered);
    if (adoptionGap <= 0) continue;

    const { prob, reasons } = acceptanceProbability(client, svc.key, band, ctx);
    const comp = buildCompetitorSignals(client, svc.key, ctx);
    const monthlyPrice = svc.pricePerUnit * adoptionGap;
    const expectedValue = monthlyPrice * prob;
    const opportunityKind: Opportunity["opportunityKind"] =
      svc.contracted > 0 ? "Upsell" : "Cross-Sell";

    let blocked = false;
    let blockReason: string | undefined;
    if (band === "red") {
      blocked = true;
      blockReason = "Red client — stabilize results & delivery before pitching";
    } else if (deliveryGap > 0) {
      blocked = true;
      blockReason = "Delivery gap on this service — under-delivery is never pitched as an upsell";
    } else if (band === "amber") {
      blocked = true;
      blockReason = "Amber client — prove value first before pitching expansion";
    }

    const currentState =
      svc.contracted > 0
        ? `${svc.contracted} unit(s)/mo contracted · ${svc.delivered} delivered`
        : "Not contracted (0 units/mo)";

    const evUSD = toUSD(expectedValue, client.currency ?? "USD");
    const evComponent = Math.min(40, Math.round((evUSD / 800) * 40));
    const readinessComponent = Math.round(prob * 35);
    const signalComponent =
      (comp.hasGap ? 15 : comp.signals.length > 0 ? 8 : 0) +
      (perf.hasMomentum ? 10 : 0);
    const rawScore = evComponent + readinessComponent + signalComponent;
    const priorityScore = Math.max(
      1,
      Math.min(100, blocked ? Math.round(rawScore * 0.65) : rawScore)
    );

    const retainerLiftPct =
      client.retainer > 0 ? Math.max(1, Math.round((monthlyPrice / client.retainer) * 100)) : 0;
    const expectedLiftPct =
      client.retainer > 0 ? Math.max(1, Math.round((expectedValue / client.retainer) * 100)) : 0;

    out.push({
      clientId: client.id,
      clientName: client.name,
      accountManager: client.accountManager,
      currency: client.currency ?? "USD",
      opportunityKind,
      service: svc.key,
      serviceLabel: serviceLabel(svc.key),
      gapUnits: adoptionGap,
      currentState,
      recommendedPlan: buildRecommendedPlan(svc, adoptionGap, compNames),
      performanceTrigger: perf.trigger,
      competitorSignals: comp.signals,
      monthlyPrice,
      expectedValue,
      retainerLiftPct,
      expectedLiftPct,
      acceptance: prob,
      acceptanceReasons: reasons,
      priorityScore,
      blocked,
      blockReason,
      alreadyBuys: svc.contracted > 0,
    });
  }

  return out.sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * Portfolio ranking: eligible pitches sorted by priority score & expected value,
 * ONE top pitch per client (no AM hours cap).
 */
export function rankOpportunities(
  clients: Client[],
  bands: Record<string, Band>,
  _managers?: AccountManager[],
  contextByClient?: Record<string, OpportunityContext>
): { scheduled: Opportunity[]; all: Opportunity[] } {
  const all: Opportunity[] = [];
  const scheduled: Opportunity[] = [];

  for (const c of clients) {
    const ctx = contextByClient?.[c.id];
    const ops = clientOpportunities(c, bands[c.id], ctx);
    all.push(...ops);
    const eligible = ops.filter((o) => !o.blocked);
    if (eligible.length > 0) {
      scheduled.push(eligible[0]);
    }
  }

  scheduled.sort((a, b) => b.priorityScore - a.priorityScore);
  all.sort((a, b) => b.priorityScore - a.priorityScore);
  return { scheduled, all };
}

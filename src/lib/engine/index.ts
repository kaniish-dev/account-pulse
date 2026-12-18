import type {
  Client,
  ClientView,
  Band,
  AccountManager,
  Opportunity,
} from "../types";
import type { ScopeSummary } from "../scopeMaster";
import { forecastClient } from "./forecast";
import { computeHealth } from "./health";
import { computeWorkload } from "./workload";
import {
  computeGaps,
  clientOpportunities,
  rankOpportunities,
  type OpportunityContext,
} from "./opportunities";
import { recommendAction } from "./actions";
import { toUSD } from "../money";

export { forecastClient } from "./forecast";
export { computeHealth, performanceScore, deliveryScore } from "./health";
export { computeWorkload } from "./workload";
export {
  computeGaps,
  clientOpportunities,
  acceptanceProbability,
  rankOpportunities,
  type OpportunityContext,
} from "./opportunities";
export { recommendAction } from "./actions";

export function computeClientView(
  client: Client,
  scopeSummary?: ScopeSummary | number | null,
  oppContext?: OpportunityContext
): ClientView {
  const resolvedScopeSummary =
    typeof scopeSummary === "object" && scopeSummary !== null ? scopeSummary : undefined;
  const resolvedDeliveryPct =
    typeof scopeSummary === "number"
      ? scopeSummary
      : resolvedScopeSummary?.deliveryHealthPct ?? undefined;

  const forecast = forecastClient(client);
  const health = computeHealth(client, forecast, resolvedDeliveryPct);
  const workload = computeWorkload(client, resolvedScopeSummary);
  const gaps = computeGaps(client);
  const ops = clientOpportunities(client, health.band, {
    ...oppContext,
    scopeSummary: oppContext?.scopeSummary ?? resolvedScopeSummary,
  });
  const eligible = ops.filter((o) => !o.blocked);
  const topOpportunity = eligible[0] ?? null;
  const recommendation = recommendAction(health.band, workload, topOpportunity);
  return { client, health, workload, gaps, recommendation, topOpportunity };
}

export interface PortfolioSummary {
  views: ClientView[];
  bands: Record<string, Band>;
  counts: { green: number; amber: number; red: number };
  retainerAtRisk: number;
  expansionReady: number;
  outOfScopeRequests: number;
  overDeliveredClients: number;
  scheduled: Opportunity[];
}

export function computePortfolio(
  clients: Client[],
  managers: AccountManager[],
  scopeSummaryByClient?: Record<string, ScopeSummary | number | null>,
  oppContextByClient?: Record<string, OpportunityContext>
): PortfolioSummary {
  const views = clients.map((c) =>
    computeClientView(
      c,
      scopeSummaryByClient ? scopeSummaryByClient[c.id] : undefined,
      oppContextByClient ? oppContextByClient[c.id] : undefined
    )
  );
  const bands: Record<string, Band> = {};
  views.forEach((v) => (bands[v.client.id] = v.health.band));

  const counts = { green: 0, amber: 0, red: 0 };
  views.forEach((v) => counts[v.health.band]++);

  const { scheduled } = rankOpportunities(clients, bands, managers, oppContextByClient);

  // Portfolio totals normalise to USD so a mixed-currency book still sums.
  const retainerAtRisk = views
    .filter((v) => v.health.band !== "green")
    .reduce((a, v) => a + toUSD(v.client.retainer, v.client.currency), 0);
  const expansionReady = scheduled.reduce((a, o) => a + toUSD(o.expectedValue, o.currency), 0);
  const outOfScopeRequests = views.reduce((a, v) => a + v.workload.outOfScopeRequests, 0);
  const overDeliveredClients = views.filter((v) => v.workload.deliveryStatus === "over").length;

  return {
    views,
    bands,
    counts,
    retainerAtRisk,
    expansionReady,
    outOfScopeRequests,
    overDeliveredClients,
    scheduled,
  };
}

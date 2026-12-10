import type {
  Client,
  ClientView,
  Band,
  AccountManager,
  Opportunity,
} from "../types";
import { forecastClient } from "./forecast";
import { computeHealth } from "./health";
import { computeWorkload } from "./workload";
import { computeGaps, clientOpportunities, rankOpportunities } from "./opportunities";
import { recommendAction } from "./actions";
import { toUSD } from "../money";

export { forecastClient } from "./forecast";
export { computeHealth, performanceScore, deliveryScore } from "./health";
export { computeWorkload } from "./workload";
export { computeGaps, clientOpportunities, acceptanceProbability, rankOpportunities } from "./opportunities";
export { recommendAction } from "./actions";

export function computeClientView(client: Client): ClientView {
  const forecast = forecastClient(client);
  const health = computeHealth(client, forecast);
  const workload = computeWorkload(client);
  const gaps = computeGaps(client);
  const ops = clientOpportunities(client, health.band);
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
  unpaidHours: number;
  scheduled: Opportunity[];
}

export function computePortfolio(
  clients: Client[],
  managers: AccountManager[]
): PortfolioSummary {
  const views = clients.map(computeClientView);
  const bands: Record<string, Band> = {};
  views.forEach((v) => (bands[v.client.id] = v.health.band));

  const counts = { green: 0, amber: 0, red: 0 };
  views.forEach((v) => counts[v.health.band]++);

  const { scheduled } = rankOpportunities(clients, bands, managers);

  // Portfolio totals normalise to USD so a mixed-currency book still sums.
  const retainerAtRisk = views
    .filter((v) => v.health.band !== "green")
    .reduce((a, v) => a + toUSD(v.client.retainer, v.client.currency), 0);
  const expansionReady = scheduled.reduce((a, o) => a + toUSD(o.expectedValue, o.currency), 0);
  const unpaidHours = views.reduce((a, v) => a + v.workload.outOfScopeHours, 0);

  return { views, bands, counts, retainerAtRisk, expansionReady, unpaidHours, scheduled };
}

import { CLIENTS, MANAGERS } from "../src/lib/data/seed";
import { computePortfolio, forecastClient, rankOpportunities } from "../src/lib/engine";
import { formatINR } from "../src/lib/money";

console.log("=== FORECAST (6M HOLT-WINTERS) ===");
for (const c of CLIENTS) {
  const f = forecastClient(c);
  console.log(
    `${c.name.padEnd(20)} last=${c.history.at(-1)?.clicks} target=${c.monthlyTarget} fc(${f.nextMonth})=${f.forecast} [${f.lower}-${f.upper}] reliable=${f.reliable}`
  );
}

console.log("\n=== PORTFOLIO ===");
const p = computePortfolio(CLIENTS, MANAGERS);
console.log("counts:", p.counts);
console.log("retainerAtRisk:", formatINR(p.retainerAtRisk, "USD"), "expansionReady:", formatINR(p.expansionReady, "USD"), "outOfScopeRequests:", p.outOfScopeRequests, "overDeliveredClients:", p.overDeliveredClients);

console.log("\n=== RANKED OPPORTUNITIES ===");
for (const o of rankOpportunities(CLIENTS, p.bands, MANAGERS).scheduled) {
  console.log(`${o.clientName} · ${o.opportunityKind} · ${o.serviceLabel}  priority=${o.priorityScore}  EV=${formatINR(o.expectedValue, o.currency)}`);
}

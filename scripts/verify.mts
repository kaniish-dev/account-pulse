import { CLIENTS, MANAGERS } from "../src/lib/data/seed";
import { computePortfolio, forecastClient } from "../src/lib/engine";

const p = computePortfolio(CLIENTS, MANAGERS);

console.log("\n=== HEALTH / ACTION ===");
for (const v of p.views) {
  console.log(
    `${v.client.name.padEnd(20)} ${v.health.band.toUpperCase().padEnd(6)} score=${String(
      v.health.score
    ).padStart(3)}  over=${v.workload.overPlan ? "Y" : "n"}  action=${v.recommendation.kind.padEnd(10)} ${v.recommendation.label}`
  );
}

console.log("\n=== COUNTS ===", p.counts);
console.log("retainerAtRisk", p.retainerAtRisk, "expansionReady", Math.round(p.expansionReady), "unpaidHours", p.unpaidHours);

console.log("\n=== SCHEDULED OPPS ===");
for (const o of p.scheduled) {
  console.log(`${o.clientName.padEnd(20)} ${o.serviceLabel.padEnd(22)} EV=$${Math.round(o.expectedValue)} acc=${Math.round(o.acceptance * 100)}% ev/hr=${Math.round(o.evPerHour)}`);
}

console.log("\n=== FORECAST (Cost Segregation drift check) ===");
const k = forecastClient(CLIENTS.find((c) => c.id === "costseg")!);
console.log("drift:", k.driftDetected, "| reliable:", k.reliable, "|", k.reliabilityReason);
console.log("next:", k.nextMonth, k.forecast, `[${k.lower}, ${k.upper}]`, "WAPE", (k.wape * 100).toFixed(1) + "%", "baseline", (k.baselineWape * 100).toFixed(1) + "%", "usingCorrection", k.usingCorrection);
console.log("last6:", k.checks.slice(-6).map((c) => `${c.month}:a${c.actual}/p${c.predicted}${c.inRange ? "" : "*"}`).join("  "));

console.log("\n=== FORECAST (all) ===");
for (const c of CLIENTS) {
  const f = forecastClient(c);
  console.log(`${c.name.padEnd(20)} WAPE=${(f.wape * 100).toFixed(1)}% base=${(f.baselineWape * 100).toFixed(1)}% corr=${f.usingCorrection ? "Y" : "n"} drift=${f.driftDetected ? "Y" : "n"} reliable=${f.reliable ? "Y" : "n"}`);
}

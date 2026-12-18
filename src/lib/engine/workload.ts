import type { Client, WorkloadResult, ServiceKey } from "../types";
import type { ScopeSummary } from "../scopeMaster";

/**
 * Workload judged strictly by Scope Delivery (delivered units vs planned scope)
 * and out-of-scope request signals — no hours tracking.
 */
export function computeWorkload(
  client: Client,
  scopeSummary?: ScopeSummary
): WorkloadResult {
  let plannedUnits = 0;
  let deliveredUnits = 0;

  if (scopeSummary && scopeSummary.plannedTotal !== null && scopeSummary.plannedTotal > 0) {
    plannedUnits = scopeSummary.plannedTotal;
    deliveredUnits = scopeSummary.completedTotal;
  } else {
    for (const s of client.services) {
      if (s.contracted > 0) {
        plannedUnits += s.contracted;
        deliveredUnits += s.delivered;
      }
    }
  }

  const usedPct = plannedUnits > 0 ? deliveredUnits / plannedUnits : 1;
  const varianceUnits = deliveredUnits - plannedUnits;
  const deliveryStatus: WorkloadResult["deliveryStatus"] =
    varianceUnits > 0 ? "over" : usedPct < 0.85 ? "under" : "on-track";

  const outOfScope = client.requests.filter((r) => !r.inScope);
  const outOfScopeRequests = outOfScope.length;

  // Count repeated out-of-scope requests by service (upsell trigger).
  const counts = new Map<ServiceKey, number>();
  for (const r of outOfScope) counts.set(r.service, (counts.get(r.service) ?? 0) + 1);
  const repeatedOutOfScope = Array.from(counts.entries())
    .map(([service, count]) => ({ service, count }))
    .filter((x) => x.count >= 3)
    .sort((a, b) => b.count - a.count);

  const overPlan = varianceUnits > 0 || repeatedOutOfScope.length > 0;
  const earlyAlert = deliveryStatus === "under" || outOfScopeRequests > 0;

  return {
    plannedUnits,
    deliveredUnits,
    usedPct,
    varianceUnits,
    deliveryStatus,
    outOfScopeRequests,
    overPlan,
    earlyAlert,
    repeatedOutOfScope,
  };
}

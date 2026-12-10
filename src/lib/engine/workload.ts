import type { Client, WorkloadResult, ServiceKey } from "../types";

/** Workload: hours used vs planned, out-of-scope load, repeat-request detection. */
export function computeWorkload(client: Client): WorkloadResult {
  const usedPct = client.plannedHours > 0 ? client.hoursUsed / client.plannedHours : 0;

  const outOfScope = client.requests.filter((r) => !r.inScope);
  const outOfScopeHours = outOfScope.reduce((a, r) => a + r.estimatedHours, 0);

  // Count repeated out-of-scope requests by service.
  const counts = new Map<ServiceKey, number>();
  for (const r of outOfScope) counts.set(r.service, (counts.get(r.service) ?? 0) + 1);
  const repeatedOutOfScope = Array.from(counts.entries())
    .map(([service, count]) => ({ service, count }))
    .filter((x) => x.count >= 3)
    .sort((a, b) => b.count - a.count);

  return {
    plannedHours: client.plannedHours,
    usedHours: client.hoursUsed,
    usedPct,
    outOfScopeHours,
    overPlan: usedPct > 1,
    earlyAlert: usedPct >= 0.8 && usedPct <= 1,
    repeatedOutOfScope,
  };
}

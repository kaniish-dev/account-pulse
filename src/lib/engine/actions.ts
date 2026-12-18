import type { Band, WorkloadResult, Opportunity, Recommendation } from "../types";

/**
 * The decision table. Health band (rescue / retain / expand) crossed with
 * workload (within plan vs over plan) gives exactly one action per client.
 */
export function recommendAction(
  band: Band,
  workload: WorkloadResult,
  topOpportunity: Opportunity | null
): Recommendation {
  const over = workload.overPlan;
  const op = topOpportunity;

  if (band === "red") {
    if (over) {
      return {
        kind: "escalate",
        label: "Escalate to leadership",
        rationale:
          "At risk of leaving while over-delivering / absorbing repeated out-of-scope requests. Needs a leadership reset on results and scope boundaries.",
        draftKind: "rescue",
      };
    }
    return {
      kind: "rescue",
      label: "Build a rescue plan",
      rationale:
        "At risk of leaving. Lead with results, deliverable recovery, and communication; park any upsell until the relationship is stable.",
      draftKind: "rescue",
    };
  }

  if (band === "amber") {
    if (over) {
      return {
        kind: "wins-scope",
        label: "Wins summary + scope reminder",
        rationale:
          "Watchlist account that is over-delivering or requesting out-of-scope work. Show the deliverables shipped, then align on scope boundaries.",
        draftKind: "wins",
      };
    }
    return {
      kind: "wins",
      label: "Send a wins summary",
      rationale: "Watchlist account. Prove deliverable progress and traffic value before pitching any expansion.",
      draftKind: "wins",
    };
  }

  // Green
  if (over && workload.repeatedOutOfScope.length > 0) {
    return {
      kind: "convert",
      label: "Convert free requests to a paid add-on",
      rationale:
        "Healthy and already asking for this work outside scope. They have told you what they will pay for — turn the repeated free requests into a priced add-on.",
      draftKind: "pitch",
    };
  }
  if (op) {
    return {
      kind: "expand",
      label: `Pitch ${op.serviceLabel}`,
      rationale: `Healthy with a clear adoption gap (+${op.retainerLiftPct}% vs retainer · expected lift +${op.expectedLiftPct}%).`,
      draftKind: "pitch",
    };
  }
  return {
    kind: "wins",
    label: "Send a wins summary",
    rationale: "Healthy, but no clear adoption gap right now. Keep the relationship warm with a wins summary.",
    draftKind: "wins",
  };
}

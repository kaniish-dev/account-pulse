import type { Band, WorkloadResult, Opportunity, Recommendation } from "../types";
import { formatMoney } from "../money";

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
          "At risk of leaving AND over plan — the agency is losing money on an account that may still churn. This needs a leadership call, not just an account-manager fix.",
        draftKind: "rescue",
      };
    }
    return {
      kind: "rescue",
      label: "Build a rescue plan",
      rationale:
        "At risk of leaving. Lead with results and communication; park any upsell until the relationship is stable.",
      draftKind: "rescue",
    };
  }

  if (band === "amber") {
    if (over) {
      return {
        kind: "wins-scope",
        label: "Wins summary + scope reminder",
        rationale:
          "Stable but unconvinced, and giving work away for free. Show the value delivered, then draw a polite line around scope.",
        draftKind: "wins",
      };
    }
    return {
      kind: "wins",
      label: "Send a wins summary",
      rationale: "Stable but unconvinced. Prove progress before any pitch — upsell is held until value is shown.",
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
      rationale: `Healthy with a clear adoption gap. Expected value ${formatMoney(
        op.expectedValue,
        op.currency
      )}/mo at ${Math.round(op.acceptance * 100)}% acceptance.`,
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

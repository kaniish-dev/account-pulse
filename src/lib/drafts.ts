import type { Client, ClientView, DraftKind, ForecastResult, Opportunity } from "./types";
import { formatMoney } from "./money";

export interface Draft {
  title: string;
  body: string;
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}
function trend(client: Client) {
  const h = client.history;
  if (h.length === 0) return { last: 0, change: 0 };
  const last = h[h.length - 1].clicks;
  const prev = h[h.length - 4]?.clicks ?? last;
  const change = prev > 0 ? (last - prev) / prev : 0;
  return { last, change };
}

export function buildDraft(
  view: ClientView,
  kind: DraftKind,
  forecast: ForecastResult,
  topOpp: Opportunity | null,
  canViewRetainer = true
): Draft {
  const c = view.client;
  const am = c.accountManager.split(" ")[0];
  const { last, change } = trend(c);
  const dir = change >= 0 ? "up" : "down";

  if (kind === "rescue") {
    const pending = c.relationship.recommendationsTotal - c.relationship.recommendationsLive;
    return {
      title: `Rescue plan — ${c.name}`,
      body: `INTERNAL TALKING POINTS (not for client)

Why flagged: health ${view.health.score}/100 (${view.health.band}). ${view.health.reason}

What the data shows
• Organic clicks are ${dir} ${pct(Math.abs(change))} over the last quarter (now ~${last.toLocaleString()}/mo vs target ${c.monthlyTarget.toLocaleString()}).
• Forecast for ${forecast.nextMonth}: ${forecast.forecast.toLocaleString()} clicks${forecast.reliable ? "" : " — range currently unreliable, flag this internally, not to the client"}.
• ${c.relationship.consecutiveMissedCalls} review call(s) missed in a row; last contact ${c.relationship.lastContactDays} days ago.
• ${pending} of ${c.relationship.recommendationsTotal} recommendations still not live on the client side.

Suggested next steps
1. Book a results review this week — lead with the plan to recover performance, not a status update.
2. Get the ${pending} pending fixes unblocked; quantify the traffic they are costing.
3. Re-establish the cadence: confirm the next two review calls now.
4. Hold any upsell until results and communication are back on track.`,
    };
  }

  if (kind === "wins") {
    const recsLive = c.relationship.recommendationsLive;
    return {
      title: `Your SEO progress — ${c.name}`,
      body: `Hi [client],

A quick snapshot of where things stand this month.

• Organic clicks are tracking around ${last.toLocaleString()} a month (${dir} ${pct(Math.abs(change))} on the quarter).
• ${recsLive} of our recommendations are now live and contributing.
• Next month we expect roughly ${forecast.lower.toLocaleString()}–${forecast.upper.toLocaleString()} clicks${forecast.reliable ? " (90% range)" : ""}.

Here's what we're focused on next, and where we'd value your input on priorities.

Happy to walk through any of this on a quick call.

Best,
${am}`,
    };
  }

  if (kind === "scope") {
    const repeats = view.workload.repeatedOutOfScope[0];
    const extraReqs = view.workload.outOfScopeRequests;
    const delivered = view.workload.deliveredUnits;
    const planned = view.workload.plannedUnits;
    return {
      title: `A note on scope — ${c.name}`,
      body: `Hi [client],

Happy to keep helping with the recent requests${repeats ? ` around ${labelFor(repeats.service)}` : ""} — we want to say yes to these.

For visibility: our core retainer${canViewRetainer ? ` (${formatMoney(c.retainer, c.currency)}/mo)` : ""} covers ${planned} planned deliverables (${delivered} delivered so far this cycle), and this month there are ${extraReqs} additional out-of-scope request(s). Rather than let those dilute core delivery, it makes sense to slot them in properly as a structured add-on.

I'll send a short proposal so we can keep this moving without slowing the core deliverables. Let me know if that works.

Best,
${am}`,
    };
  }

  // pitch
  const op = topOpp;
  if (!op) {
    return { title: `Proposal — ${c.name}`, body: "No eligible opportunity to pitch right now." };
  }
  return {
    title: `${op.serviceLabel} — proposal for ${c.name}`,
    body: `Hi [client],

Looking at your own data, there's a clear opportunity in ${op.serviceLabel.toLowerCase()}.

Why now
${evidenceLine(c, op)}

What we'd do
• Close the gap between what's in place today and what the evidence says the account needs (${op.gapUnits} unit(s)/mo).
• Fold it into the existing reporting so you see the impact against the same numbers.

Commercials
• Proposed scope expansion: +${op.retainerLiftPct}% vs current monthly retainer (+${op.gapUnits} unit(s)/mo).
• Based on comparable accounts and observed gaps, we expect strong adoption across priority search queries.

If it's useful I'll put a one-pager together with the specifics.

Best,
${am}`,
  };
}

function evidenceLine(c: Client, op: Opportunity): string {
  const svc = c.services.find((s) => s.key === op.service);
  if (svc?.evidenceNote) return `• ${svc.evidenceNote}`;
  return `• The evidence points to ${op.serviceLabel.toLowerCase()} as the next unlock for growth.`;
}

function labelFor(key: string): string {
  const map: Record<string, string> = {
    technical: "technical / schema work",
    content: "extra content",
    offpage: "link building",
    aisearch: "LLMs, AI Overviews & AI KPIs (GEO)",
    local: "local SEO",
    gmb: "Google Business Profile (GMB) optimization",
    aso: "App Store Optimization (ASO)",
    digitalpr: "digital PR",
    cro: "CRO",
  };
  return map[key] ?? key;
}

import { getClients, getManagers } from "@/lib/store";
import { computePortfolio, rankOpportunities } from "@/lib/engine";
import { PageHeader } from "@/components/PageHeader";
import { OpportunitiesView } from "@/components/OpportunitiesView";
import { toUSD } from "@/lib/money";
import type { Opportunity } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OpportunitiesPage() {
  const [clients, managers] = await Promise.all([getClients(), getManagers()]);
  const portfolio = computePortfolio(clients, managers);
  const { scheduled, all } = rankOpportunities(clients, portfolio.bands, managers);

  const scheduledKeys = scheduled.map((o) => o.clientId + o.service);
  const evUSD = (ops: Opportunity[]) =>
    ops.reduce((a, o) => a + toUSD(o.expectedValue, o.currency), 0);

  const totalEvUsd = evUSD(all.filter((o) => !o.blocked));
  const scheduledEvUsd = evUSD(scheduled);
  const avgAcceptancePct = Math.round(
    (all.reduce((a, o) => a + o.acceptance, 0) / (all.length || 1)) * 100
  );

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Expansion Opportunities"
        title="Upsell &amp; cross-sell"
        description="Service gaps and expansion pitches matched to account manager capacity."
      />

      <OpportunitiesView
        opportunities={all}
        scheduledKeys={scheduledKeys}
        clients={clients}
        totalEvUsd={totalEvUsd}
        scheduledEvUsd={scheduledEvUsd}
        eligibleCount={all.filter((o) => !o.blocked).length}
        scheduledCount={scheduled.length}
        blockedCount={all.filter((o) => o.blocked).length}
        avgAcceptancePct={avgAcceptancePct}
      />
    </div>
  );
}

import { getClients, getManagers } from "@/lib/store";
import { readOpsState } from "@/lib/opsStore";
import { getClientScopeSummaryMap } from "@/lib/scopeStore";
import { computePortfolio, rankOpportunities, type OpportunityContext } from "@/lib/engine";
import { OpportunitiesView } from "@/components/OpportunitiesView";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function OpportunitiesPage() {
  const [clients, managers, ops, scopeMap] = await Promise.all([
    getClients(),
    getManagers(),
    readOpsState(),
    getClientScopeSummaryMap("2026-12"),
  ]);

  const contextByClient: Record<string, OpportunityContext> = {};
  for (const c of clients) {
    contextByClient[c.id] = {
      competitors: ops.competitorsByClient[c.id] ?? [],
      authority: ops.authorityByClient[c.id] ?? null,
      keywords: ops.keywordsByClient[c.id] ?? [],
      scopeSummary: scopeMap[c.id] ?? undefined,
    };
  }

  const portfolio = computePortfolio(clients, managers, scopeMap, contextByClient);
  const { scheduled, all } = rankOpportunities(
    clients,
    portfolio.bands,
    managers,
    contextByClient
  );
  const unscheduled = all.filter((o) => o.blocked);

  const avgReadyLiftPct =
    scheduled.length > 0
      ? Math.round(
          scheduled.reduce((s, o) => s + o.retainerLiftPct, 0) / scheduled.length
        )
      : 0;
  const avgExpectedLiftPct =
    scheduled.length > 0
      ? Math.round(
          scheduled.reduce((s, o) => s + o.expectedLiftPct, 0) / scheduled.length
        )
      : 0;

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Expansion · Upsell & Cross-Sell"
        title="Upsell & Cross-Sell Pipeline"
        description="Performance-triggered expansion plans combining Scope Master delivery health, search momentum, and live competitor gaps — sized as % lift vs current retainer."
      />

      <OpportunitiesView
        all={all}
        scheduled={scheduled}
        unscheduled={unscheduled}
        avgReadyLiftPct={avgReadyLiftPct}
        avgExpectedLiftPct={avgExpectedLiftPct}
        bands={portfolio.bands}
        clients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          industry: c.industry,
          accountManager: c.accountManager,
          domain: c.dataSources?.gsc ?? c.dataSources?.ga4 ?? "",
          configuredCompetitors: c.competitors ?? [],
        }))}
        competitorsByClient={ops.competitorsByClient}
        authorityByClient={ops.authorityByClient}
      />
    </div>
  );
}

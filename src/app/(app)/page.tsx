import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getClients, getManagers } from "@/lib/store";
import { computePortfolio } from "@/lib/engine";
import { PageHeader } from "@/components/PageHeader";
import { StatTile } from "@/components/ui";
import { PortfolioTable, type PortfolioRow } from "@/components/PortfolioTable";
import { OutcomeLog } from "@/components/OutcomeLog";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const [clients, managers] = await Promise.all([getClients(), getManagers()]);
  const portfolio = computePortfolio(clients, managers);

  const rows: PortfolioRow[] = portfolio.views.map((v) => ({
    id: v.client.id,
    name: v.client.name,
    industry: v.client.industry,
    accountManager: v.client.accountManager,
    retainer: v.client.retainer,
    band: v.health.band,
    score: v.health.score,
    reason: v.recommendation.rationale.split(".")[0] + ".",
    actionLabel: v.recommendation.label,
    overPlan: v.workload.overPlan,
    usedPct: v.workload.usedPct,
    outOfScopeHours: v.workload.outOfScopeHours,
    topOppEV: v.topOpportunity?.expectedValue ?? null,
    spark: v.client.history.slice(-12).map((p) => p.clicks),
  }));

  const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Client health · December 2026"
        title="One action per client"
        description="Built from results, relationship and workload signals. Every score and ranking is computed by fixed rules — the AI only drafts the message."
        right={
          <Link href="/onboarding" className="btn-primary">
            <UserPlus size={16} /> Add client
          </Link>
        }
      />

      <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Retainer at risk"
          value={money(portfolio.retainerAtRisk)}
          sub={`${portfolio.counts.red} red · ${portfolio.counts.amber} amber`}
          emphasis
        />
        <StatTile
          label="Expansion ready"
          value={money(portfolio.expansionReady) + "/mo"}
          sub={`${portfolio.scheduled.length} pitches fit AM hours`}
        />
        <StatTile label="Unpaid work" value={`${portfolio.unpaidHours} hrs`} sub="Out-of-scope this month" />
        <StatTile
          label="Book health"
          value={`${portfolio.counts.green}/${portfolio.views.length}`}
          sub="Clients healthy"
        />
      </div>

      <div className="mb-7">
        <PortfolioTable rows={rows} />
      </div>

      <OutcomeLog />
    </div>
  );
}

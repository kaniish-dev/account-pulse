import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getClients, getManagers, getOutcomes } from "@/lib/store";
import { computePortfolio } from "@/lib/engine";
import { formatINR } from "@/lib/money";
import {
  computeClicksTrendPct,
  computePortfolioClicksTrendPct,
  computeTargetDeltaPct,
  computeTotalRetainerUSD,
  computeWorkloadHeadroomPct,
} from "@/lib/trends";
import { PageHeader } from "@/components/PageHeader";
import { ClientHealthView } from "@/components/ClientHealthView";
import { type PortfolioRow } from "@/components/PortfolioTable";
import { OutcomeLog } from "@/components/OutcomeLog";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const [clients, managers, outcomes] = await Promise.all([getClients(), getManagers(), getOutcomes()]);
  const portfolio = computePortfolio(clients, managers);

  const totalRetainerUSD = computeTotalRetainerUSD(clients);
  const riskPct =
    portfolio.retainerAtRisk > 0 && totalRetainerUSD > 0
      ? -Math.round((portfolio.retainerAtRisk / totalRetainerUSD) * 1000) / 10
      : 0;
  const expansionPct =
    portfolio.expansionReady > 0 && totalRetainerUSD > 0
      ? Math.round((portfolio.expansionReady / totalRetainerUSD) * 1000) / 10
      : 0;
  const unpaidTrend = portfolio.unpaidHours > 0 ? -portfolio.unpaidHours : 0;
  const portfolioClicksTrendPct = computePortfolioClicksTrendPct(clients);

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
    clicksTrendPct: computeClicksTrendPct(v.client.history),
    targetGapPct: computeTargetDeltaPct(v.client.history, v.client.monthlyTarget),
    headroomPct: computeWorkloadHeadroomPct(v.workload.usedPct),
  }));

  const money = (n: number) => formatINR(n, "USD");

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Client health · December 2026"
        title="One action per client"
        description="Portfolio health, risk alerts, and next actions across active client accounts."
        right={
          <Link href="/onboarding" className="btn-primary">
            <UserPlus size={16} /> Add client
          </Link>
        }
      />

      <ClientHealthView
        stats={{
          retainerAtRiskFormatted: money(portfolio.retainerAtRisk),
          riskSub: `${portfolio.counts.red} red · ${portfolio.counts.amber} amber`,
          riskPct,
          expansionReadyFormatted: `${money(portfolio.expansionReady)}/mo`,
          expansionSub: `${portfolio.scheduled.length} pitches fit AM hours`,
          expansionPct,
          unpaidHours: portfolio.unpaidHours,
          unpaidTrend,
          greenCount: portfolio.counts.green,
          totalCount: portfolio.views.length,
          portfolioClicksTrendPct,
        }}
        rows={rows}
      />

      <OutcomeLog initialOutcomes={outcomes} />
    </div>
  );
}

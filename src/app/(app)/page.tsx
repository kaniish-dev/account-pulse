import Link from "next/link";
import { UserPlus } from "lucide-react";
import { getClients, getManagers, getOutcomes } from "@/lib/store";
import { getRolePermissions, readOpsState } from "@/lib/opsStore";
import { getClientScopeSummaryMap } from "@/lib/scopeStore";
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
import { CreateSepButton } from "@/components/CreateSepModal";
import { type PortfolioRow } from "@/components/PortfolioTable";
import { OutcomeLog } from "@/components/OutcomeLog";
import { getClientDomain } from "@/lib/domains";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const [clients, managers, outcomes, scopeMap, ops] = await Promise.all([
    getClients(),
    getManagers(),
    getOutcomes(),
    getClientScopeSummaryMap("2026-12"),
    readOpsState(),
  ]);
  const canViewRetainer = getRolePermissions(ops.activeRole).canViewRetainer;
  const portfolio = computePortfolio(clients, managers, scopeMap);

  const totalRetainerUSD = computeTotalRetainerUSD(clients);
  const riskPct =
    portfolio.retainerAtRisk > 0 && totalRetainerUSD > 0
      ? -Math.round((portfolio.retainerAtRisk / totalRetainerUSD) * 1000) / 10
      : 0;
  const expansionPct =
    portfolio.expansionReady > 0 && totalRetainerUSD > 0
      ? Math.round((portfolio.expansionReady / totalRetainerUSD) * 1000) / 10
      : 0;
  const outOfScopeTrend = portfolio.outOfScopeRequests > 0 ? -portfolio.outOfScopeRequests : 0;
  const portfolioClicksTrendPct = computePortfolioClicksTrendPct(clients);

  const rows: PortfolioRow[] = portfolio.views.map((v) => ({
    id: v.client.id,
    name: v.client.name,
    industry: v.client.industry,
    accountManager: v.client.accountManager,
    retainer: canViewRetainer ? v.client.retainer : 0,
    band: v.health.band,
    score: v.health.score,
    reason: v.recommendation.rationale.split(".")[0] + ".",
    actionLabel: v.recommendation.label,
    overPlan: v.workload.overPlan,
    usedPct: v.workload.usedPct,
    deliveryStatus: v.workload.deliveryStatus,
    deliveredUnits: v.workload.deliveredUnits,
    plannedUnits: v.workload.plannedUnits,
    outOfScopeRequests: v.workload.outOfScopeRequests,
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
          <>
            <CreateSepButton
              clients={clients.map((c) => ({
                id: c.id,
                name: c.name,
                domain: getClientDomain(c) || undefined,
              }))}
            />
            <Link href="/onboarding" className="btn-primary">
              <UserPlus size={16} /> Add client
            </Link>
          </>
        }
      />

      <ClientHealthView
        stats={{
          retainerAtRiskFormatted: canViewRetainer ? money(portfolio.retainerAtRisk) : "Locked",
          riskSub: canViewRetainer
            ? `${portfolio.counts.red} red · ${portfolio.counts.amber} amber`
            : `${portfolio.counts.red} red · ${portfolio.counts.amber} amber · Authorities only`,
          riskPct,
          expansionReadyFormatted: `+${Math.round(expansionPct)}% book lift`,
          expansionSub: `${portfolio.scheduled.length} ready expansion plans`,
          expansionPct,
          overDeliveredCount: portfolio.overDeliveredClients,
          outOfScopeRequests: portfolio.outOfScopeRequests,
          outOfScopeTrend,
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

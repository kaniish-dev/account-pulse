"use client";

import { useState } from "react";
import { PortfolioTable, type HealthTileFilter, type PortfolioRow } from "./PortfolioTable";
import { StatTile } from "./ui";

export interface ClientHealthSummaryStats {
  retainerAtRiskFormatted: string;
  riskSub: string;
  riskPct: number;
  expansionReadyFormatted: string;
  expansionSub: string;
  expansionPct: number;
  overDeliveredCount: number;
  outOfScopeRequests: number;
  outOfScopeTrend: number;
  greenCount: number;
  totalCount: number;
  portfolioClicksTrendPct: number | null;
}

export function ClientHealthView({
  stats,
  rows,
}: {
  stats: ClientHealthSummaryStats;
  rows: PortfolioRow[];
}) {
  const [activeTile, setActiveTile] = useState<HealthTileFilter | null>(null);

  const toggle = (key: HealthTileFilter) => {
    setActiveTile((prev) => (prev === key ? null : key));
  };

  return (
    <>
      <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Retainer at risk"
          value={stats.retainerAtRiskFormatted}
          sub={stats.riskSub}
          trend={stats.riskPct}
          trendLabel="of book"
          emphasis
          active={activeTile === "risk_book"}
          onClick={() => toggle("risk_book")}
        />
        <StatTile
          label="Expansion ready"
          value={stats.expansionReadyFormatted}
          sub={stats.expansionSub}
          trend={stats.expansionPct}
          trendLabel="lift"
          active={activeTile === "expansion"}
          onClick={() => toggle("expansion")}
        />
        <StatTile
          label="Over-delivered / Extra"
          value={`${stats.overDeliveredCount} clients`}
          sub={`${stats.outOfScopeRequests} out-of-scope requests`}
          trend={stats.outOfScopeTrend}
          trendUnit=" req"
          active={activeTile === "unpaid"}
          onClick={() => toggle("unpaid")}
        />
        <StatTile
          label="Book health"
          value={`${stats.greenCount}/${stats.totalCount}`}
          sub="Clients healthy"
          trend={stats.portfolioClicksTrendPct}
          trendLabel="MoM"
          active={activeTile === "healthy"}
          onClick={() => toggle("healthy")}
        />
      </div>

      <div className="mb-7">
        <PortfolioTable
          rows={rows}
          tileFilter={activeTile}
          onClearTileFilter={() => setActiveTile(null)}
        />
      </div>
    </>
  );
}

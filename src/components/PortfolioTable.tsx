"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, Search } from "lucide-react";
import type { Band } from "@/lib/types";
import { HealthChip, HealthMetricTrend, Sparkline } from "./ui";
import { useSlidingIndicator } from "./Tactile";

export interface PortfolioRow {
  id: string;
  name: string;
  industry: string;
  accountManager: string;
  retainer: number;
  band: Band;
  score: number;
  reason: string;
  actionLabel: string;
  overPlan: boolean;
  usedPct: number;
  deliveryStatus: "over" | "on-track" | "under";
  deliveredUnits: number;
  plannedUnits: number;
  outOfScopeRequests: number;
  topOppEV: number | null;
  spark: number[];
  clicksTrendPct: number | null;
  targetGapPct: number | null;
  headroomPct: number;
}

export type HealthTileFilter = "risk_book" | "expansion" | "unpaid" | "healthy";

const FILTERS: { key: "all" | Band; label: string }[] = [
  { key: "all", label: "All" },
  { key: "red", label: "At risk" },
  { key: "amber", label: "Watch" },
  { key: "green", label: "Healthy" },
];

const BAND_RANK: Record<Band, number> = { red: 0, amber: 1, green: 2 };

export function PortfolioTable({
  rows,
  tileFilter = null,
  onClearTileFilter,
}: {
  rows: PortfolioRow[];
  tileFilter?: HealthTileFilter | null;
  onClearTileFilter?: () => void;
}) {
  const [filter, setFilter] = useState<"all" | Band>("all");
  const [q, setQ] = useState("");
  const effectiveBandFilter: "all" | Band = tileFilter === "healthy" ? "green" : filter;
  const { containerRef, setItemRef, rect } = useSlidingIndicator<HTMLDivElement>(effectiveBandFilter);

  const filtered = useMemo(() => {
    let list = rows.filter((r) =>
      q ? (r.name + r.industry + r.accountManager).toLowerCase().includes(q.toLowerCase()) : true
    );

    if (tileFilter === "risk_book") {
      list = list.filter((r) => r.band === "red" || r.band === "amber");
    } else if (tileFilter === "expansion") {
      list = list.filter((r) => r.topOppEV !== null && r.topOppEV > 0);
    } else if (tileFilter === "unpaid") {
      list = list.filter((r) => r.outOfScopeRequests > 0 || r.overPlan);
    } else if (tileFilter === "healthy") {
      list = list.filter((r) => r.band === "green");
    } else if (filter !== "all") {
      list = list.filter((r) => r.band === filter);
    }

    if (tileFilter === "expansion") {
      return [...list].sort((a, b) => (b.topOppEV ?? 0) - (a.topOppEV ?? 0));
    }
    if (tileFilter === "unpaid") {
      return [...list].sort((a, b) => b.outOfScopeRequests - a.outOfScopeRequests || b.usedPct - a.usedPct);
    }
    return [...list].sort((a, b) => BAND_RANK[a.band] - BAND_RANK[b.band] || a.score - b.score);
  }, [rows, filter, tileFilter, q]);

  const summary = useMemo(() => {
    if (filtered.length === 0) return null;
    const avgScore = Math.round(filtered.reduce((a, r) => a + r.score, 0) / filtered.length);
    const avgUsedPct = Math.round((filtered.reduce((a, r) => a + r.usedPct, 0) / filtered.length) * 100);
    const withTrend = filtered.filter((r) => r.clicksTrendPct !== null);
    const avgClicksTrend =
      withTrend.length > 0
        ? withTrend.reduce((a, r) => a + (r.clicksTrendPct as number), 0) / withTrend.length
        : null;
    return { avgScore, avgUsedPct, avgClicksTrend };
  }, [filtered]);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div ref={containerRef} className="relative inline-flex w-full max-w-full flex-wrap items-center gap-1 rounded-xl border border-paper-border bg-paper-soft p-1 sm:w-auto">
          {rect.ready && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-lg bg-ink shadow-tactile-xs"
              style={{
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
                transition:
                  "transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1), width 280ms cubic-bezier(0.34, 1.56, 0.64, 1), height 280ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            />
          )}
          {FILTERS.map((f) => {
            const count = f.key === "all" ? rows.length : rows.filter((r) => r.band === f.key).length;
            const active = effectiveBandFilter === f.key && (!tileFilter || tileFilter === "healthy");
            return (
              <button
                key={f.key}
                ref={setItemRef(f.key)}
                onClick={() => {
                  onClearTileFilter?.();
                  setFilter(f.key);
                }}
                className={clsx(
                  "relative z-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  active ? "text-white" : "text-ink-muted hover:text-ink"
                )}
              >
                {f.label} <span className={clsx("font-mono text-[11px]", active ? "text-white/70" : "text-ink-faint")}>{count}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tileFilter && tileFilter !== "healthy" && (
            <div className="flex items-center gap-2 rounded-xl border border-ink/20 bg-paper-soft px-3 py-1.5 font-mono text-[11px] font-semibold text-ink">
              <span>
                {tileFilter === "risk_book"
                  ? "Tab: Retainer at risk (Red + Amber)"
                  : tileFilter === "expansion"
                    ? "Tab: Expansion ready"
                    : "Tab: Over-delivered / Out-of-scope"}
              </span>
              {tileFilter === "expansion" && (
                <Link href="/opportunities" className="underline decoration-ink/40 hover:decoration-ink">
                  Upsell &amp; cross-sell →
                </Link>
              )}
              {tileFilter === "unpaid" && (
                <Link href="/workload" className="underline decoration-ink/40 hover:decoration-ink">
                  Workload view →
                </Link>
              )}
              <button
                type="button"
                onClick={onClearTileFilter}
                className="rounded border border-paper-border bg-white px-1.5 py-0.5 text-[10px] hover:border-ink"
              >
                Clear ×
              </button>
            </div>
          )}
          <div className="relative w-full sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-ink-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search clients"
              className="inp py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>
      </div>
      <div className="hairline" />

      {/* Column headers (desktop) */}
      <div className="hidden grid-cols-[1.45fr_0.85fr_1.35fr_1.15fr_0.35fr] gap-4 px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint lg:grid">
        <div>Client</div>
        <div>Health</div>
        <div>Recommended action</div>
        <div className="text-right">Trend &amp; workload</div>
        <div></div>
      </div>

      <ul className="divide-y divide-paper-line">
        {filtered.map((r) => (
          <li key={r.id}>
            <Link
              href={`/clients/${r.id}`}
              className="group grid grid-cols-1 gap-3 px-4 py-4 transition-colors hover:bg-paper-soft sm:px-5 lg:grid-cols-[1.45fr_0.85fr_1.35fr_1.15fr_0.35fr] lg:items-center lg:gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className={clsx("accent", `accent-${r.band}`)} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold tracking-tight text-ink">{r.name}</div>
                  <div className="truncate text-xs text-ink-faint">{r.industry} · {r.accountManager}</div>
                </div>
                <ArrowUpRight size={15} className="shrink-0 text-ink-faint lg:hidden" />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-col lg:items-start lg:gap-1">
                <div className="flex items-center gap-2">
                  <HealthChip band={r.band} />
                  <span className="tnum text-xs font-semibold text-ink-muted">{r.score}</span>
                </div>
                <HealthMetricTrend value={r.targetGapPct} label="vs target" />
              </div>

              <div className="min-w-0">
                <div className="line-clamp-2 text-sm font-semibold text-ink lg:truncate">{r.actionLabel}</div>
                <div className="line-clamp-2 text-xs text-ink-faint lg:truncate">{r.reason}</div>
              </div>

              <div className="flex w-full items-center justify-between gap-3 border-t border-paper-line/70 pt-2.5 lg:w-auto lg:justify-end lg:border-t-0 lg:pt-0">
                <div className="flex items-center gap-2">
                  <Sparkline points={r.spark} width={62} height={22} />
                  <HealthMetricTrend value={r.clicksTrendPct} badge />
                </div>
                <div className="min-w-[74px] text-right">
                  <div className={clsx("tnum text-sm font-semibold", r.overPlan && "text-ink")}>
                    {Math.round(r.usedPct * 100)}%
                  </div>
                  <div className="font-mono text-[10px] uppercase tracking-wide text-ink-faint">
                    {r.deliveryStatus === "over"
                      ? "over-delivered"
                      : r.deliveryStatus === "under"
                        ? "under-delivered"
                        : "on scope"}
                  </div>
                </div>
              </div>

              <div className="hidden justify-end lg:flex">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-transparent transition-all duration-200 ease-spring group-hover:border-ink group-hover:bg-white group-hover:shadow-tactile-xs">
                  <ArrowUpRight size={15} className="text-ink-faint transition-transform duration-200 ease-spring group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink" />
                </span>
              </div>
            </Link>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="px-5 py-10 text-center text-sm text-ink-faint">No clients match.</li>
        )}
      </ul>

      {/* Summary row */}
      {summary && (
        <div className="grid grid-cols-2 items-center gap-3 border-t border-paper-line bg-paper-soft px-4 py-3 sm:px-5 lg:grid-cols-[1.45fr_0.85fr_1.35fr_1.15fr_0.35fr]">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
            Summary · {filtered.length} {filtered.length === 1 ? "client" : "clients"}
          </div>
          <div className="flex items-center justify-end gap-2 font-mono text-xs text-ink-muted lg:justify-start">
            <span>Avg health</span>
            <span className="tnum font-bold text-ink">{summary.avgScore}</span>
          </div>
          <div className="hidden font-mono text-[11px] text-ink-faint lg:block">
            Portfolio averages
          </div>
          <div className="col-span-2 flex items-center justify-between gap-3 border-t border-paper-line/60 pt-2 lg:col-span-1 lg:justify-end lg:border-t-0 lg:pt-0">
            <HealthMetricTrend value={summary.avgClicksTrend} badge label="avg MoM" />
            <div className="min-w-[58px] text-right font-mono text-xs font-semibold text-ink tnum">
              {summary.avgUsedPct}%
            </div>
          </div>
          <div className="hidden lg:block" />
        </div>
      )}
    </div>
  );
}

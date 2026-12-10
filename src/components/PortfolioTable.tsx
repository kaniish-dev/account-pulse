"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, Search } from "lucide-react";
import type { Band } from "@/lib/types";
import { HealthChip, Sparkline } from "./ui";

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
  outOfScopeHours: number;
  topOppEV: number | null;
  spark: number[];
}

const FILTERS: { key: "all" | Band; label: string }[] = [
  { key: "all", label: "All" },
  { key: "red", label: "At risk" },
  { key: "amber", label: "Watch" },
  { key: "green", label: "Healthy" },
];

const BAND_RANK: Record<Band, number> = { red: 0, amber: 1, green: 2 };

export function PortfolioTable({ rows }: { rows: PortfolioRow[] }) {
  const [filter, setFilter] = useState<"all" | Band>("all");
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    return rows
      .filter((r) => (filter === "all" ? true : r.band === filter))
      .filter((r) => (q ? (r.name + r.industry + r.accountManager).toLowerCase().includes(q.toLowerCase()) : true))
      .sort((a, b) => BAND_RANK[a.band] - BAND_RANK[b.band] || a.score - b.score);
  }, [rows, filter, q]);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          {FILTERS.map((f) => {
            const count = f.key === "all" ? rows.length : rows.filter((r) => r.band === f.key).length;
            return (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={clsx(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  filter === f.key ? "bg-ink text-white" : "text-ink-muted hover:bg-paper-muted"
                )}
              >
                {f.label} <span className="opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search clients"
            className="w-full rounded-lg border border-paper-line bg-paper-soft py-1.5 pl-9 pr-3 text-sm outline-none focus:border-ink sm:w-56"
          />
        </div>
      </div>
      <div className="hairline" />

      {/* Column headers (desktop) */}
      <div className="hidden grid-cols-[1.6fr_0.8fr_1.5fr_0.9fr_0.5fr] gap-4 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint lg:grid">
        <div>Client</div>
        <div>Health</div>
        <div>Recommended action</div>
        <div className="text-right">Workload</div>
        <div></div>
      </div>

      <ul className="divide-y divide-paper-line">
        {filtered.map((r) => (
          <li key={r.id}>
            <Link
              href={`/clients/${r.id}`}
              className="group flex items-stretch gap-4 px-5 py-4 transition-colors hover:bg-paper-soft lg:grid lg:grid-cols-[1.6fr_0.8fr_1.5fr_0.9fr_0.5fr] lg:items-center"
            >
              <div className="flex items-center gap-3">
                <div className={clsx("accent", `accent-${r.band}`)} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{r.name}</div>
                  <div className="truncate text-xs text-ink-faint">{r.industry} · {r.accountManager}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <HealthChip band={r.band} />
                <span className="tnum text-xs text-ink-faint">{r.score}</span>
              </div>

              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{r.actionLabel}</div>
                <div className="truncate text-xs text-ink-faint">{r.reason}</div>
              </div>

              <div className="flex items-center justify-end gap-3">
                <div className="hidden sm:block"><Sparkline points={r.spark} width={72} height={24} /></div>
                <div className="text-right">
                  <div className={clsx("tnum text-sm font-medium", r.overPlan && "font-semibold")}>
                    {Math.round(r.usedPct * 100)}%
                  </div>
                  <div className="text-[11px] text-ink-faint">{r.overPlan ? "over plan" : "of plan"}</div>
                </div>
              </div>

              <div className="hidden justify-end lg:flex">
                <ArrowUpRight size={16} className="text-ink-faint opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </Link>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="px-5 py-10 text-center text-sm text-ink-faint">No clients match.</li>
        )}
      </ul>
    </div>
  );
}

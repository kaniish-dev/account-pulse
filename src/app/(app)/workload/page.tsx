import Link from "next/link";
import clsx from "clsx";
import { ArrowUpRight, AlertTriangle, CheckCircle2, TrendingUp } from "lucide-react";
import { getClients, getManagers } from "@/lib/store";
import { getRolePermissions, readOpsState } from "@/lib/opsStore";
import { getClientScopeSummaryMap } from "@/lib/scopeStore";
import { computePortfolio } from "@/lib/engine";
import { formatINR, toUSD } from "@/lib/money";
import { HealthChip, StatTile } from "@/components/ui";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function WorkloadPage() {
  const [clients, managers, scopeMap, ops] = await Promise.all([
    getClients(),
    getManagers(),
    getClientScopeSummaryMap("2026-12"),
    readOpsState(),
  ]);
  const canViewRetainer = getRolePermissions(ops.activeRole).canViewRetainer;

  const portfolio = computePortfolio(clients, managers, scopeMap);

  const views = [...portfolio.views].sort((a, b) => {
    const rank = (s: "over" | "under" | "on-track") =>
      s === "over" ? 0 : s === "under" ? 1 : 2;
    const diff = rank(a.workload.deliveryStatus) - rank(b.workload.deliveryStatus);
    if (diff !== 0) return diff;
    return (
      b.workload.outOfScopeRequests - a.workload.outOfScopeRequests ||
      b.workload.usedPct - a.workload.usedPct
    );
  });

  const totalDelivered = views.reduce((s, v) => s + v.workload.deliveredUnits, 0);
  const totalPlanned = views.reduce((s, v) => s + v.workload.plannedUnits, 0);
  const avgDeliveryPct =
    totalPlanned > 0 ? Math.round((totalDelivered / totalPlanned) * 100) : 0;

  const overDelivered = views.filter((v) => v.workload.deliveryStatus === "over");
  const underDelivered = views.filter((v) => v.workload.deliveryStatus === "under");
  const onScope = views.filter((v) => v.workload.deliveryStatus === "on-track");
  const outOfScopeClients = views.filter((v) => v.workload.outOfScopeRequests > 0);
  const totalRetainerUSD = views.reduce(
    (s, v) => s + toUSD(v.client.retainer, v.client.currency),
    0
  );

  const overDeliveredRetainer = overDelivered.reduce(
    (s, v) => s + toUSD(v.client.retainer, v.client.currency),
    0
  );

  // Per Account Manager scope roll-up
  const amMap = new Map<
    string,
    {
      name: string;
      clients: number;
      delivered: number;
      planned: number;
      overCount: number;
      underCount: number;
      outOfScope: number;
      retainer: number;
    }
  >();
  for (const v of views) {
    const key = v.client.accountManager || "Unassigned";
    const entry = amMap.get(key) ?? {
      name: key,
      clients: 0,
      delivered: 0,
      planned: 0,
      overCount: 0,
      underCount: 0,
      outOfScope: 0,
      retainer: 0,
    };
    entry.clients += 1;
    entry.delivered += v.workload.deliveredUnits;
    entry.planned += v.workload.plannedUnits;
    if (v.workload.deliveryStatus === "over") entry.overCount += 1;
    if (v.workload.deliveryStatus === "under") entry.underCount += 1;
    entry.outOfScope += v.workload.outOfScopeRequests;
    entry.retainer += toUSD(v.client.retainer, v.client.currency);
    amMap.set(key, entry);
  }
  const managerLoads = Array.from(amMap.values()).sort(
    (a, b) => b.retainer - a.retainer
  );

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Workload & profitability · December 2026"
        title="Scope delivery & unit economics"
        description="Workload, over-delivery risk, and effective retainer yield measured strictly by deliverables completed vs planned scope."
        right={
          <Link href="/opportunities" className="btn-secondary">
            Upsell &amp; cross-sell pipeline →
          </Link>
        }
      />

      <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Avg scope delivery"
          value={`${avgDeliveryPct}%`}
          sub={`${totalDelivered} / ${totalPlanned} deliverables done`}
          emphasis
        />
        <StatTile
          label="Over-delivered"
          value={`${overDelivered.length}`}
          sub={
            canViewRetainer
              ? `${formatINR(overDeliveredRetainer, "USD")} retainer compressing yield`
              : `Yield compressing · retainers restricted`
          }
        />
        <StatTile
          label="Out-of-scope requests"
          value={`${portfolio.outOfScopeRequests}`}
          sub={`Across ${outOfScopeClients.length} client${outOfScopeClients.length === 1 ? "" : "s"}`}
        />
        <StatTile
          label="Under-delivered"
          value={`${underDelivered.length}`}
          sub={`${onScope.length} on-scope · ${underDelivered.length} behind`}
        />
      </div>

      {/* Profitability & Delivery Risk Strip */}
      {(overDelivered.length > 0 || underDelivered.length > 0) && (
        <div className="mb-7 grid gap-4 md:grid-cols-2">
          <div className="card-inset p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-ink-faint">
                <TrendingUp size={14} className="text-amber-600" />
                <span>Over-delivery &amp; margin compression</span>
              </div>
              <span className="badge badge-ink">
                {overDelivered.length} client{overDelivered.length === 1 ? "" : "s"}
              </span>
            </div>
            {overDelivered.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">
                No accounts are currently over-delivering past contracted scope.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {overDelivered.map((v) => (
                  <li
                    key={v.client.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-paper-border bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/clients/${v.client.id}`}
                        className="truncate text-sm font-semibold text-ink hover:underline"
                      >
                        {v.client.name}
                      </Link>
                      <div className="text-xs text-ink-faint">
                        {v.workload.deliveredUnits}/{v.workload.plannedUnits} units · +
                        {v.workload.varianceUnits} over-delivered
                        {v.workload.outOfScopeRequests > 0
                          ? ` · ${v.workload.outOfScopeRequests} out-of-scope req`
                          : ""}
                      </div>
                    </div>
                    <Link
                      href={`/opportunities`}
                      className="shrink-0 font-mono text-[11px] font-semibold text-ink hover:underline"
                    >
                      Convert to tier →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card-inset p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-ink-faint">
                <AlertTriangle size={14} className="text-red-600" />
                <span>Under-delivered &amp; retention watch</span>
              </div>
              <span className="badge badge-ink">
                {underDelivered.length} client{underDelivered.length === 1 ? "" : "s"}
              </span>
            </div>
            {underDelivered.length === 0 ? (
              <p className="mt-3 text-sm text-ink-muted">
                All active accounts are tracking on or above monthly scope pace.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {underDelivered.map((v) => (
                  <li
                    key={v.client.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-paper-border bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/clients/${v.client.id}`}
                        className="truncate text-sm font-semibold text-ink hover:underline"
                      >
                        {v.client.name}
                      </Link>
                      <div className="text-xs text-ink-faint">
                        {v.workload.deliveredUnits}/{v.workload.plannedUnits} units ·{" "}
                        {Math.abs(v.workload.varianceUnits)} units remaining (
                        {Math.round(v.workload.usedPct * 100)}%)
                      </div>
                    </div>
                    <Link
                      href={`/clients/${v.client.id}`}
                      className="shrink-0 font-mono text-[11px] font-semibold text-ink hover:underline"
                    >
                      Inspect scope →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Client Scope Unit Economics Table */}
      <div className="card mb-7 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Client scope delivery &amp; unit profitability
            </h2>
            <p className="text-xs text-ink-faint">
              Effective revenue per delivered unit drops when teams over-deliver without formal scope expansion.
            </p>
          </div>
          <div className="font-mono text-xs text-ink-muted">
            {canViewRetainer ? (
              <>
                Total book: <strong className="tnum text-ink">{formatINR(totalRetainerUSD, "USD")}/mo</strong>
              </>
            ) : (
              <span>Retainer columns restricted ({ops.activeRole})</span>
            )}
          </div>
        </div>
        <div className="hairline" />

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-paper-line font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-3 font-semibold">Client</th>
                <th className="px-3 py-3 font-semibold">Health</th>
                <th className="px-3 py-3 font-semibold">Scope delivered</th>
                <th className="px-3 py-3 font-semibold">Variance</th>
                <th className="px-3 py-3 font-semibold text-right">Out-of-scope</th>
                <th className="px-3 py-3 font-semibold text-right">Retainer</th>
                <th className="px-3 py-3 font-semibold text-right">Rev / Planned unit</th>
                <th className="px-3 py-3 font-semibold text-right">Rev / Delivered unit</th>
                <th className="px-5 py-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {views.map((v) => {
                const { client, workload, health } = v;
                const pct = Math.round(workload.usedPct * 100);
                const revPerPlanned =
                  workload.plannedUnits > 0
                    ? Math.round(client.retainer / workload.plannedUnits)
                    : null;
                const revPerDelivered =
                  workload.deliveredUnits > 0
                    ? Math.round(client.retainer / workload.deliveredUnits)
                    : null;
                const yieldCompressed =
                  revPerPlanned !== null &&
                  revPerDelivered !== null &&
                  revPerDelivered < revPerPlanned;

                return (
                  <tr
                    key={client.id}
                    className="transition-colors hover:bg-paper-soft"
                  >
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/clients/${client.id}`}
                        className="group inline-flex items-center gap-1.5 font-semibold text-ink hover:underline"
                      >
                        <span>{client.name}</span>
                        <ArrowUpRight
                          size={13}
                          className="text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        />
                      </Link>
                      <div className="text-xs text-ink-faint">
                        {client.accountManager} · {client.industry}
                      </div>
                    </td>

                    <td className="px-3 py-3.5">
                      <HealthChip band={health.band} />
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="tnum font-semibold text-ink">
                          {workload.deliveredUnits}/{workload.plannedUnits}
                        </span>
                        <span className="tnum font-mono text-xs text-ink-faint">
                          ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-paper-soft">
                        <div
                          className={clsx(
                            "h-full rounded-full",
                            workload.deliveryStatus === "over"
                              ? "bg-amber-500"
                              : workload.deliveryStatus === "under"
                                ? "bg-red-500"
                                : "bg-emerald-600"
                          )}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </td>

                    <td className="px-3 py-3.5 tnum text-xs font-mono">
                      {workload.varianceUnits > 0 ? (
                        <span className="font-semibold text-amber-700">
                          +{workload.varianceUnits} over
                        </span>
                      ) : workload.varianceUnits < 0 ? (
                        <span className="text-red-700">
                          {workload.varianceUnits} behind
                        </span>
                      ) : (
                        <span className="text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 size={12} /> Exact
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3.5 text-right tnum font-mono text-xs">
                      {workload.outOfScopeRequests > 0 ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                          {workload.outOfScopeRequests} req
                        </span>
                      ) : (
                        <span className="text-ink-faint">—</span>
                      )}
                    </td>

                    <td className="px-3 py-3.5 text-right tnum font-semibold text-ink">
                      {canViewRetainer ? (
                        formatINR(client.retainer, client.currency)
                      ) : (
                        <span className="font-mono text-[11px] font-normal text-ink-faint">Restricted</span>
                      )}
                    </td>

                    <td className="px-3 py-3.5 text-right tnum font-mono text-xs text-ink-muted">
                      {canViewRetainer
                        ? revPerPlanned !== null
                          ? formatINR(revPerPlanned, client.currency)
                          : "—"
                        : "Restricted"}
                    </td>

                    <td className="px-3 py-3.5 text-right tnum font-mono text-xs">
                      {canViewRetainer ? (
                        <span
                          className={clsx(
                            "font-semibold",
                            yieldCompressed ? "text-amber-700" : "text-ink"
                          )}
                        >
                          {revPerDelivered !== null
                            ? formatINR(revPerDelivered, client.currency)
                            : "—"}
                        </span>
                      ) : (
                        <span className="text-ink-faint">Restricted</span>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <span
                        className={clsx(
                          "badge",
                          workload.deliveryStatus === "over"
                            ? "badge-amber"
                            : workload.deliveryStatus === "under"
                              ? "badge-red"
                              : "badge-green"
                        )}
                      >
                        {workload.deliveryStatus === "over"
                          ? "Over-delivered"
                          : workload.deliveryStatus === "under"
                            ? "Under-delivered"
                            : "On scope"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Account Manager Scope Load */}
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight text-ink">
              Account manager scope load
            </h2>
            <p className="text-xs text-ink-faint">
              Deliverable load and variance across owners — balanced by deliverables, not hours.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {managerLoads.map((am) => {
            const pct =
              am.planned > 0 ? Math.round((am.delivered / am.planned) * 100) : 0;
            return (
              <div
                key={am.name}
                className="rounded-xl border border-paper-border bg-paper-soft p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-ink">{am.name}</div>
                  <div className="tnum font-mono text-xs text-ink-muted">
                    {am.clients} {am.clients === 1 ? "client" : "clients"}
                  </div>
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <div className="tnum text-lg font-bold text-ink">
                    {am.delivered}/{am.planned}{" "}
                    <span className="text-xs font-normal text-ink-faint">
                      units ({pct}%)
                    </span>
                  </div>
                  {canViewRetainer && (
                    <div className="tnum font-mono text-xs font-semibold text-ink-muted">
                      {formatINR(am.retainer, "USD")}
                    </div>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-mono text-ink-faint">
                  {am.overCount > 0 && (
                    <span className="text-amber-700">
                      {am.overCount} over-delivered
                    </span>
                  )}
                  {am.underCount > 0 && (
                    <span className="text-red-700">
                      {am.underCount} under-delivered
                    </span>
                  )}
                  {am.outOfScope > 0 && (
                    <span>{am.outOfScope} out-of-scope req</span>
                  )}
                  {am.overCount === 0 &&
                    am.underCount === 0 &&
                    am.outOfScope === 0 && (
                      <span className="text-emerald-700">On target</span>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

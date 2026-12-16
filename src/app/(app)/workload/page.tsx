import Link from "next/link";
import { getClients, getManagers } from "@/lib/store";
import { computePortfolio } from "@/lib/engine";
import { serviceLabel } from "@/lib/services";
import { formatINR, formatMoney, toINR } from "@/lib/money";
import { readOpsState, getRolePermissions } from "@/lib/opsStore";
import { readScopeStore } from "@/lib/scopeStore";
import { readSettings } from "@/lib/settingsStore";
import { PageHeader } from "@/components/PageHeader";
import { StatTile, Bar } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function WorkloadPage() {
  const [clients, managers, ops, settings, scopeStore] = await Promise.all([
    getClients(),
    getManagers(),
    readOpsState(),
    readSettings(),
    readScopeStore(),
  ]);
  const portfolio = computePortfolio(clients, managers);
  const perms = getRolePermissions(ops.activeRole);
  const rawRate = settings.blendedHourlyRate || 7000;
  // Normalize legacy USD rate values (e.g. 85) into INR/hr.
  const blendedRateInr = rawRate < 500 ? Math.round(toINR(rawRate, "USD")) : Math.round(rawRate);

  const rows = portfolio.views
    .map((v) => {
      const w = v.workload;
      const retainerInr = toINR(v.client.retainer, v.client.currency);
      const clientScopeItems = scopeStore.items.filter(
        (i) => i.clientId === v.client.id && i.period === "2026-12"
      );
      const scopePlanned = clientScopeItems.reduce((s, i) => s + (i.plannedQuantity ?? 0), 0);
      const scopeCompleted = clientScopeItems.reduce((s, i) => s + (i.completedQuantity ?? 0), 0);
      const scopeCompletionPct =
        scopePlanned > 0 ? Math.round((scopeCompleted / scopePlanned) * 100) : Math.round(w.usedPct * 100);
      const scopeTags = clientScopeItems.map(
        (i) => `${i.activityName}: ${i.completedQuantity ?? 0}/${i.plannedQuantity ?? 0}`
      );

      const unpaidValue = w.outOfScopeHours * blendedRateInr;
      const estDeliveryCost = w.usedHours * blendedRateInr;
      const grossContribution = retainerInr - estDeliveryCost;
      const revPerDeliveryHour = w.usedHours > 0 ? retainerInr / w.usedHours : 0;
      const revPerDeliverable = scopeCompleted > 0 ? retainerInr / scopeCompleted : 0;

      const deliveryPattern =
        w.usedPct > 1.05
          ? "Over-delivery"
          : scopeCompletionPct < 70
            ? "Behind Scope"
            : "On Scope";

      return {
        v,
        scopePlanned,
        scopeCompleted,
        scopeCompletionPct,
        scopeTags,
        unpaidValue,
        estDeliveryCost,
        grossContribution,
        revPerDeliveryHour,
        revPerDeliverable,
        deliveryPattern,
      };
    })
    .sort((a, b) => Number(b.v.workload.overPlan) - Number(a.v.workload.overPlan) || b.v.workload.usedPct - a.v.workload.usedPct);

  const unpaidHours = portfolio.views.reduce((a, v) => a + v.workload.outOfScopeHours, 0);
  const overPlan = portfolio.views.filter((v) => v.workload.overPlan).length;
  const nearLimit = portfolio.views.filter((v) => v.workload.earlyAlert).length;
  const unpaidValue = unpaidHours * blendedRateInr;
  const totalGrossContribution = rows.reduce((s, r) => s + r.grossContribution, 0);
  const totalScopePlanned = rows.reduce((s, r) => s + r.scopePlanned, 0);
  const totalScopeCompleted = rows.reduce((s, r) => s + r.scopeCompleted, 0);
  const avgScopeCompletionPct =
    totalScopePlanned > 0 ? Math.round((totalScopeCompleted / totalScopePlanned) * 100) : 0;

  const money = (n: number) => formatINR(n, "INR");

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker={`Workload & profitability · ${ops.activeRole}`}
        title="Scope-wise workload & margin"
        description="Scope deliverable completion matched against monthly retainers, delivery hours, and out-of-scope leakage."
      />

      {!perms.canViewProfitability && (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-mono text-xs text-amber-900">
          Role boundary active (`{ops.activeRole}`): Financial margin and Gross Contribution columns are hidden.
        </div>
      )}

      <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Unpaid work" value={`${unpaidHours} hrs`} sub={`Blended rate ${formatINR(blendedRateInr)}/hr`} emphasis />
        <StatTile
          label="Scope delivery"
          value={`${avgScopeCompletionPct}%`}
          sub={`${totalScopeCompleted} / ${totalScopePlanned} contracted units`}
        />
        <StatTile label="Hours over / near" value={`${overPlan} / ${nearLimit}`} sub="Over plan / 80%+ plan" />
        <StatTile
          label={perms.canViewProfitability ? "Gross Contribution (Est.)" : "Avg Scope Utilization"}
          value={
            perms.canViewProfitability
              ? money(totalGrossContribution)
              : `${avgScopeCompletionPct}%`
          }
          sub={perms.canViewProfitability ? `Unpaid leakage ≈ ${money(unpaidValue)}` : "Financials role-restricted"}
        />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
          <h3 className="text-base font-bold tracking-[-0.02em]">
            Scope &amp; resource profitability by client
          </h3>
          <Link href="/scope" className="font-mono text-xs font-semibold text-ink hover:underline">
            Edit Contracted Scope →
          </Link>
        </div>
        <div className="hairline" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-2.5 font-semibold">Client &amp; Scope Breakdown</th>
                <th className="py-2.5 pr-4 font-semibold">Scope Delivered</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Hours Used</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Unplanned</th>
                {perms.canViewProfitability && (
                  <>
                    <th className="py-2.5 pr-4 font-semibold tnum">Rev / Unit</th>
                    <th className="py-2.5 pr-4 font-semibold tnum">Rev / Hr</th>
                    <th className="py-2.5 pr-4 font-semibold tnum">Gross Contrib</th>
                  </>
                )}
                <th className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {rows.map(({
                v,
                scopePlanned,
                scopeCompleted,
                scopeCompletionPct,
                scopeTags,
                grossContribution,
                revPerDeliveryHour,
                revPerDeliverable,
                deliveryPattern,
              }) => {
                const w = v.workload;
                const status = w.overPlan
                  ? { label: "Over plan", cls: "chip-red" }
                  : scopeCompletionPct < 70
                    ? { label: "Behind scope", cls: "chip-amber" }
                    : { label: "On scope", cls: "chip-green" };
                return (
                  <tr key={v.client.id} className="hover:bg-paper-soft">
                    <td className="px-5 py-3">
                      <Link href={`/scope?client=${v.client.id}`} className="font-medium hover:underline">
                        {v.client.name}
                      </Link>
                      <div className="text-xs text-ink-faint">
                        {v.client.accountManager}
                        {perms.canViewProfitability ? ` · ${formatMoney(v.client.retainer, v.client.currency)}/mo` : ""}
                      </div>
                      {scopeTags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {scopeTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-paper-border bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-soft"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4" style={{ minWidth: 150 }}>
                      <div className="flex items-center gap-2">
                        <div className="w-24">
                          <Bar value={scopeCompleted} max={Math.max(1, scopePlanned)} />
                        </div>
                        <span className="tnum text-xs font-semibold text-ink">
                          {scopeCompleted}/{scopePlanned}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-ink-faint">
                        {scopeCompletionPct}% scope done
                      </div>
                    </td>
                    <td className="py-3 pr-4 tnum">
                      <div className="text-xs font-medium">{w.usedHours}/{w.plannedHours}h</div>
                      <div className="font-mono text-[10px] text-ink-faint">
                        {Math.round(w.usedPct * 100)}% hrs
                      </div>
                    </td>
                    <td className="py-3 pr-4 tnum">{w.outOfScopeHours ? `${w.outOfScopeHours} hrs` : "—"}</td>
                    {perms.canViewProfitability && (
                      <>
                        <td className="py-3 pr-4 font-mono text-xs tnum text-ink-soft">
                          {revPerDeliverable > 0 ? `${formatINR(revPerDeliverable)}/u` : "—"}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs tnum">
                          {revPerDeliveryHour > 0 ? `${formatINR(revPerDeliveryHour)}/h` : "—"}
                        </td>
                        <td
                          className={`py-3 pr-4 font-mono text-xs font-semibold tnum ${
                            grossContribution >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"
                          }`}
                        >
                          {money(grossContribution)}
                        </td>
                      </>
                    )}
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={status.cls}>{status.label}</span>
                        <span className="font-mono text-[10px] text-ink-faint">{deliveryPattern}</span>
                      </div>
                      {w.repeatedOutOfScope.length > 0 && (
                        <div className="mt-1 text-[11px] text-ink-faint">
                          {w.repeatedOutOfScope[0].count}× {serviceLabel(w.repeatedOutOfScope[0].service)} → upsell
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-4 text-xs text-ink-faint">
        Scope counts reflect active deliverables in Scope Master ({formatINR(blendedRateInr)}/hr workspace blended rate).
      </p>
    </div>
  );
}

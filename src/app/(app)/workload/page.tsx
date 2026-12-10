import Link from "next/link";
import { getClients, getManagers } from "@/lib/store";
import { computePortfolio } from "@/lib/engine";
import { serviceLabel } from "@/lib/services";
import { formatMoney, fromUSD } from "@/lib/money";
import { PageHeader } from "@/components/PageHeader";
import { StatTile, Bar } from "@/components/ui";

export const dynamic = "force-dynamic";

// Blended delivery rate used to turn unpaid hours into a rough $ figure.
// Clearly an estimate — true cost/profitability needs timesheet data (phase 3b).
const BLENDED_RATE = 85;

export default async function WorkloadPage() {
  const [clients, managers] = await Promise.all([getClients(), getManagers()]);
  const portfolio = computePortfolio(clients, managers);

  const rows = portfolio.views
    .map((v) => {
      const unpaidValue = v.workload.outOfScopeHours * BLENDED_RATE;
      const effectiveRate = v.workload.usedHours > 0 ? v.client.retainer / v.workload.usedHours : 0;
      return { v, unpaidValue, effectiveRate };
    })
    .sort((a, b) => Number(b.v.workload.overPlan) - Number(a.v.workload.overPlan) || b.v.workload.usedPct - a.v.workload.usedPct);

  const unpaidHours = portfolio.views.reduce((a, v) => a + v.workload.outOfScopeHours, 0);
  const overPlan = portfolio.views.filter((v) => v.workload.overPlan).length;
  const nearLimit = portfolio.views.filter((v) => v.workload.earlyAlert).length;
  const unpaidValue = unpaidHours * BLENDED_RATE;

  const money = (n: number) => `$${Math.round(n).toLocaleString()}`;

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Workload & profitability"
        title="Where are we working for free?"
        description="Hours used against plan for every client, the out-of-scope work that isn't being paid for, and where over-servicing is quietly eating margin. Repeated out-of-scope requests become the strongest upsell signal."
      />

      <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Unpaid work" value={`${unpaidHours} hrs`} sub={`≈ ${money(unpaidValue)} at $${BLENDED_RATE}/hr`} emphasis />
        <StatTile label="Over plan" value={`${overPlan}`} sub="Clients above 100%" />
        <StatTile label="Near limit" value={`${nearLimit}`} sub="At 80%+ of plan" />
        <StatTile label="Est. unpaid value" value={money(unpaidValue)} sub="Blended-rate estimate" />
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4">
          <h3 className="text-sm font-semibold">Workload by client</h3>
        </div>
        <div className="hairline" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-2.5 font-semibold">Client</th>
                <th className="py-2.5 pr-4 font-semibold">Hours vs plan</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Used</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Out-of-scope</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Est. unpaid</th>
                <th className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {rows.map(({ v, unpaidValue }) => {
                const w = v.workload;
                const status = w.overPlan
                  ? { label: "Over plan", cls: "chip-red" }
                  : w.earlyAlert
                    ? { label: "80%+ used", cls: "chip-amber" }
                    : { label: "On plan", cls: "chip-green" };
                return (
                  <tr key={v.client.id} className="hover:bg-paper-soft">
                    <td className="px-5 py-3">
                      <Link href={`/clients/${v.client.id}`} className="font-medium hover:underline">{v.client.name}</Link>
                      <div className="text-xs text-ink-faint">{v.client.accountManager} · {formatMoney(v.client.retainer, v.client.currency)}/mo</div>
                    </td>
                    <td className="py-3 pr-4" style={{ minWidth: 140 }}>
                      <div className="flex items-center gap-2">
                        <div className="w-24"><Bar value={w.usedHours} max={w.plannedHours} over={w.overPlan} /></div>
                        <span className="tnum text-xs text-ink-faint">{w.usedHours}/{w.plannedHours}h</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 tnum font-medium">{Math.round(w.usedPct * 100)}%</td>
                    <td className="py-3 pr-4 tnum">{w.outOfScopeHours ? `${w.outOfScopeHours} hrs` : "—"}</td>
                    <td className="py-3 pr-4 tnum">{unpaidValue ? formatMoney(fromUSD(unpaidValue, v.client.currency), v.client.currency) : "—"}</td>
                    <td className="px-5 py-3">
                      <span className={status.cls}>{status.label}</span>
                      {w.repeatedOutOfScope.length > 0 && (
                        <div className="mt-1 text-[11px] text-ink-faint">{w.repeatedOutOfScope[0].count}× {serviceLabel(w.repeatedOutOfScope[0].service)} → upsell</div>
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
        Unpaid value is an estimate at a blended ${BLENDED_RATE}/hr. True cost and margin per client need delivery-team
        rates and real time tracking — the next step on the roadmap.
      </p>
    </div>
  );
}

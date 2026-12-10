import { getClients, getManagers } from "@/lib/store";
import { computePortfolio, rankOpportunities } from "@/lib/engine";
import { PageHeader } from "@/components/PageHeader";
import { StatTile, Tag } from "@/components/ui";
import { SERVICE_ORDER, SERVICES } from "@/lib/services";
import { formatMoney, toUSD } from "@/lib/money";
import type { Opportunity } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OpportunitiesPage() {
  const [clients, managers] = await Promise.all([getClients(), getManagers()]);
  const portfolio = computePortfolio(clients, managers);
  const { scheduled, all } = rankOpportunities(clients, portfolio.bands, managers);

  const scheduledKey = new Set(scheduled.map((o) => o.clientId + o.service));
  // Totals sum across currencies, so normalise to the USD base for the KPI tiles.
  const usd = (n: number) => `$${Math.round(n).toLocaleString()}`;
  const evUSD = (ops: Opportunity[]) => ops.reduce((a, o) => a + toUSD(o.expectedValue, o.currency), 0);

  function status(o: Opportunity): { label: string; cls: string } {
    if (scheduledKey.has(o.clientId + o.service)) return { label: "Scheduled", cls: "chip-red" };
    if (!o.blocked) return { label: "Ready · AM at capacity", cls: "chip-amber" };
    return { label: o.blockReason ?? "Blocked", cls: "chip-green" };
  }

  const totalEV = evUSD(all.filter((o) => !o.blocked));

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Challenge 2.3 · Expansion opportunities"
        title="Upsell &amp; cross-sell"
        description="Every gap between what a client buys and what the evidence says they need — ranked by expected value and fitted to each account manager's free hours. Red clients and under-delivered services are blocked."
      />

      <div className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Identified / mo" value={usd(totalEV)} sub={`${all.filter((o) => !o.blocked).length} eligible gaps`} />
        <StatTile label="Scheduled / mo" value={usd(evUSD(scheduled))} sub={`${scheduled.length} fit AM hours`} emphasis />
        <StatTile label="Blocked" value={`${all.filter((o) => o.blocked).length}`} sub="Red or delivery-gap" />
        <StatTile label="Avg acceptance" value={`${Math.round((all.reduce((a, o) => a + o.acceptance, 0) / (all.length || 1)) * 100)}%`} sub="Rule-based estimate" />
      </div>

      {/* Ranked list */}
      <div className="card mb-7 overflow-hidden">
        <div className="px-5 py-4"><h3 className="text-sm font-semibold">Ranked opportunities</h3></div>
        <div className="hairline" />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="px-5 py-2.5 font-semibold">Client / service</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Price/mo</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Accept.</th>
                <th className="py-2.5 pr-4 font-semibold tnum">EV/mo</th>
                <th className="py-2.5 pr-4 font-semibold tnum">EV/hr</th>
                <th className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {all.map((o) => {
                const st = status(o);
                return (
                  <tr key={o.clientId + o.service}>
                    <td className="px-5 py-3">
                      <div className="font-medium">{o.clientName}</div>
                      <div className="text-xs text-ink-faint">{o.serviceLabel} · {o.gapUnits} unit(s) · {o.accountManager}</div>
                    </td>
                    <td className="py-3 pr-4 tnum">{formatMoney(o.monthlyPrice, o.currency)}</td>
                    <td className="py-3 pr-4 tnum" title={o.acceptanceReasons.join(" · ")}>{Math.round(o.acceptance * 100)}%</td>
                    <td className="py-3 pr-4 tnum font-semibold">{formatMoney(o.expectedValue, o.currency)}</td>
                    <td className="py-3 pr-4 tnum text-ink-faint">{Math.round(o.evPerHour)}</td>
                    <td className="px-5 py-3"><span className={st.cls}>{st.label}</span></td>
                  </tr>
                );
              })}
              {all.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-ink-faint">No adoption gaps found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Service map */}
      <div className="card card-pad">
        <h3 className="text-sm font-semibold">Service map</h3>
        <p className="mt-0.5 text-xs text-ink-faint">Contracted units per month. <Tag>→n</Tag> marks where the evidence says the level should be higher (adoption gap). <Tag>behind</Tag> marks under-delivery.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-2 pr-4 font-semibold">Client</th>
                {SERVICE_ORDER.map((k) => (
                  <th key={k} className="py-2 pr-3 text-center font-semibold">{SERVICES[k].short}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {clients.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-4 font-medium">{c.name}</td>
                  {SERVICE_ORDER.map((k) => {
                    const svc = c.services.find((s) => s.key === k);
                    if (!svc || (svc.contracted === 0 && svc.expected === 0)) {
                      return <td key={k} className="py-2.5 pr-3 text-center text-paper-line">·</td>;
                    }
                    const adoption = svc.expected > svc.contracted;
                    const behind = svc.contracted > 0 && svc.delivered < svc.contracted;
                    return (
                      <td key={k} className="py-2.5 pr-3 text-center">
                        <span className={svc.contracted > 0 ? "tnum font-medium" : "tnum text-ink-faint"}>{svc.contracted || "0"}</span>
                        {adoption && <span className="tnum ml-0.5 text-[11px] font-semibold">→{svc.expected}</span>}
                        {behind && <div className="text-[10px] text-ink-faint">behind</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

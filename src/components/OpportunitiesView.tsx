"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, Check, Copy, Sparkles } from "lucide-react";
import type { Client, Opportunity, ServiceKey } from "@/lib/types";
import { SERVICES, SERVICE_ORDER } from "@/lib/services";
import { formatINR } from "@/lib/money";
import { StatTile, Tag } from "./ui";

type OppFilter = "all" | "eligible" | "scheduled" | "blocked" | "high_accept";

export function OpportunitiesView({
  opportunities,
  scheduledKeys,
  clients,
  totalEvUsd,
  scheduledEvUsd,
  eligibleCount,
  scheduledCount,
  blockedCount,
  avgAcceptancePct,
}: {
  opportunities: Opportunity[];
  scheduledKeys: string[];
  clients: Client[];
  totalEvUsd: number;
  scheduledEvUsd: number;
  eligibleCount: number;
  scheduledCount: number;
  blockedCount: number;
  avgAcceptancePct: number;
}) {
  const [filter, setFilter] = useState<OppFilter>("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(
    opportunities[0] ? `${opportunities[0].clientId}:${opportunities[0].service}` : null
  );
  const [outcomeByKey, setOutcomeByKey] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const scheduledSet = useMemo(() => new Set(scheduledKeys), [scheduledKeys]);

  const toggle = (k: OppFilter) => setFilter((prev) => (prev === k ? "all" : k));

  const filtered = useMemo(() => {
    return opportunities.filter((o) => {
      const k = o.clientId + o.service;
      if (filter === "eligible") return !o.blocked;
      if (filter === "scheduled") return scheduledSet.has(k);
      if (filter === "blocked") return o.blocked;
      if (filter === "high_accept") return o.acceptance >= 0.5 && !o.blocked;
      return true;
    });
  }, [opportunities, filter, scheduledSet]);

  const selectedOpp = useMemo(
    () =>
      opportunities.find((o) => `${o.clientId}:${o.service}` === selectedKey) ??
      filtered[0] ??
      null,
    [opportunities, selectedKey, filtered]
  );

  function statusBadge(o: Opportunity): { label: string; cls: string } {
    const key = `${o.clientId}:${o.service}`;
    if (outcomeByKey[key] === "accepted") return { label: "Pitch Accepted", cls: "chip-green" };
    if (outcomeByKey[key] === "pending") return { label: "Pitch Sent", cls: "chip-amber" };
    if (outcomeByKey[key] === "declined") return { label: "Declined", cls: "chip-red" };
    if (scheduledSet.has(o.clientId + o.service)) return { label: "Scheduled", cls: "chip-green" };
    if (!o.blocked) return { label: "Ready · AM at capacity", cls: "chip-amber" };
    return { label: o.blockReason ?? "Blocked", cls: "chip-red" };
  }

  function buildPitchCopy(o: Opportunity): string {
    const priceInr = formatINR(o.monthlyPrice, o.currency);
    return `Hi ${o.clientName} team,\n\nBased on recent account performance (${o.acceptanceReasons.join("; ") || "organic & AI search opportunity"}), we recommend adding ${o.gapUnits} unit(s) of ${o.serviceLabel} (${priceInr}/mo).\n\nEstimated monthly expected value: ${formatINR(o.expectedValue, o.currency)}/mo.\nLet's review this in our next weekly sync so we can slot it into this month's execution scope.`;
  }

  async function recordOutcome(o: Opportunity, result: "accepted" | "pending" | "declined") {
    const key = `${o.clientId}:${o.service}`;
    setSavingKey(key);
    try {
      await fetch("/api/outcomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: o.clientId,
          clientName: o.clientName,
          action: `Upsell Pitch: ${o.serviceLabel} (+${o.gapUnits} unit)`,
          result,
          note: `${formatINR(o.monthlyPrice, o.currency)}/mo · EV ${formatINR(o.expectedValue, o.currency)}`,
        }),
      });
      setOutcomeByKey((prev) => ({ ...prev, [key]: result }));
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="space-y-7">
      {/* Clickable Summary KPI Tabs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Identified / mo"
          value={formatINR(totalEvUsd, "USD")}
          sub={`${eligibleCount} eligible gaps`}
          active={filter === "eligible"}
          onClick={() => toggle("eligible")}
        />
        <StatTile
          label="Scheduled / mo"
          value={formatINR(scheduledEvUsd, "USD")}
          sub={`${scheduledCount} fit AM hours`}
          emphasis
          active={filter === "scheduled"}
          onClick={() => toggle("scheduled")}
        />
        <StatTile
          label="Blocked"
          value={`${blockedCount}`}
          sub="Red or delivery-gap"
          active={filter === "blocked"}
          onClick={() => toggle("blocked")}
        />
        <StatTile
          label="Avg acceptance"
          value={`${avgAcceptancePct}%`}
          sub="High-fit conversion"
          active={filter === "high_accept"}
          onClick={() => toggle("high_accept")}
        />
      </div>

      {/* Main Split: Clickable Ranked Table + Interactive Pitch Action Workbench */}
      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
            <div>
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Ranked opportunities ({filtered.length})
              </h3>
              <p className="mt-0.5 text-xs text-ink-faint">
                Click any opportunity row to inspect reasons, copy pitch, or log decision.
              </p>
            </div>
            {filter !== "all" && (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 font-mono text-[11px] font-semibold text-ink hover:border-ink"
              >
                Show All ({opportunities.length}) ×
              </button>
            )}
          </div>
          <div className="hairline" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                  <th className="px-5 py-2.5 font-semibold">Client / service</th>
                  <th className="py-2.5 pr-4 font-semibold tnum">Price/mo</th>
                  <th className="py-2.5 pr-4 font-semibold tnum">Accept.</th>
                  <th className="py-2.5 pr-4 font-semibold tnum">EV/mo</th>
                  <th className="py-2.5 pr-4 font-semibold tnum">EV/hr</th>
                  <th className="px-5 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-line">
                {filtered.map((o) => {
                  const st = statusBadge(o);
                  const rowKey = `${o.clientId}:${o.service}`;
                  const active = selectedOpp && `${selectedOpp.clientId}:${selectedOpp.service}` === rowKey;
                  return (
                    <tr
                      key={rowKey}
                      onClick={() => setSelectedKey(rowKey)}
                      className={clsx(
                        "cursor-pointer transition-colors hover:bg-paper-soft",
                        active && "bg-paper-soft ring-1 ring-inset ring-ink/15"
                      )}
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2 font-medium text-ink">
                          {active && <span className="h-2 w-2 rounded-full bg-ink" />}
                          {o.clientName}
                        </div>
                        <div className="text-xs text-ink-faint">
                          {o.serviceLabel} · {o.gapUnits} unit(s) · {o.accountManager}
                        </div>
                      </td>
                      <td className="py-3 pr-4 tnum">{formatINR(o.monthlyPrice, o.currency)}</td>
                      <td className="py-3 pr-4 tnum" title={o.acceptanceReasons.join(" · ")}>
                        {Math.round(o.acceptance * 100)}%
                      </td>
                      <td className="py-3 pr-4 tnum font-semibold">
                        {formatINR(o.expectedValue, o.currency)}
                      </td>
                      <td className="py-3 pr-4 tnum text-ink-faint">
                        {formatINR(o.evPerHour, o.currency)}/h
                      </td>
                      <td className="px-5 py-3">
                        <span className={st.cls}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-ink-faint">
                      No matching opportunities in this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Opportunity Pitch & Action Panel */}
        <div className="card card-pad flex flex-col justify-between">
          {selectedOpp ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="kicker">Opportunity Action Workbench</div>
                  <span className={statusBadge(selectedOpp).cls}>
                    {statusBadge(selectedOpp).label}
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
                  {selectedOpp.clientName} — {selectedOpp.serviceLabel}
                </h3>
                <p className="mt-0.5 text-xs text-ink-faint">
                  Owner: {selectedOpp.accountManager} · Gap: +{selectedOpp.gapUnits} unit(s) · {selectedOpp.pitchHours}h AM effort
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl border border-paper-border bg-paper-soft p-3 font-mono text-xs">
                <div>
                  <div className="text-[10px] text-ink-faint">ADD-ON PRICE</div>
                  <div className="font-bold text-ink tnum">
                    {formatINR(selectedOpp.monthlyPrice, selectedOpp.currency)}/mo
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-faint">EXPECTED VALUE</div>
                  <div className="font-bold text-[#16A34A] tnum">
                    {formatINR(selectedOpp.expectedValue, selectedOpp.currency)}/mo
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-faint">ACCEPTANCE</div>
                  <div className="font-bold text-ink tnum">
                    {Math.round(selectedOpp.acceptance * 100)}%
                  </div>
                </div>
              </div>

              <div>
                <div className="kicker">Supporting Evidence &amp; Reasoning</div>
                <ul className="mt-2 space-y-1.5 text-xs text-ink-soft">
                  {selectedOpp.blocked && selectedOpp.blockReason && (
                    <li className="rounded-lg border border-[#DC2626]/25 bg-[#FEE2E2] px-3 py-2 text-[#DC2626]">
                      <strong>Guardrail active:</strong> {selectedOpp.blockReason}
                    </li>
                  )}
                  {selectedOpp.acceptanceReasons.map((r, i) => (
                    <li key={i} className="rounded-lg border border-paper-border bg-white px-3 py-2">
                      • {r}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="kicker">Client Pitch Draft</span>
                  <button
                    type="button"
                    onClick={() => {
                      const k = `${selectedOpp.clientId}:${selectedOpp.service}`;
                      navigator.clipboard?.writeText(buildPitchCopy(selectedOpp));
                      setCopiedKey(k);
                      setTimeout(() => setCopiedKey(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ink hover:underline"
                  >
                    {copiedKey === `${selectedOpp.clientId}:${selectedOpp.service}` ? (
                      <>
                        <Check size={12} /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={12} /> Copy pitch
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={5}
                  value={buildPitchCopy(selectedOpp)}
                  className="inp font-sans text-xs leading-relaxed text-ink-soft"
                />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingKey === `${selectedOpp.clientId}:${selectedOpp.service}`}
                  onClick={() => recordOutcome(selectedOpp, "pending")}
                  className="btn-ghost py-2 text-xs"
                >
                  Mark Pitch Sent
                </button>
                <button
                  type="button"
                  disabled={savingKey === `${selectedOpp.clientId}:${selectedOpp.service}`}
                  onClick={() => recordOutcome(selectedOpp, "accepted")}
                  className="btn-primary py-2 text-xs"
                >
                  <Sparkles size={12} /> Accepted
                </button>
                <button
                  type="button"
                  disabled={savingKey === `${selectedOpp.clientId}:${selectedOpp.service}`}
                  onClick={() => recordOutcome(selectedOpp, "declined")}
                  className="btn-ghost py-2 text-xs text-[#DC2626]"
                >
                  Declined
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-paper-line pt-3 font-mono text-[11px]">
                <Link
                  href={`/scope?client=${selectedOpp.clientId}`}
                  className="inline-flex items-center gap-1 font-semibold text-ink hover:underline"
                >
                  Add to Client Scope <ArrowUpRight size={12} />
                </Link>
                <Link
                  href={`/clients/${selectedOpp.clientId}`}
                  className="inline-flex items-center gap-1 text-ink-soft hover:text-ink hover:underline"
                >
                  Open Account Detail <ArrowUpRight size={12} />
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-ink-faint">
              Select any opportunity row to view pitch actions.
            </div>
          )}
        </div>
      </div>

      {/* Clickable Service Map Matrix */}
      <div className="card card-pad">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold tracking-[-0.02em]">Service map</h3>
            <p className="mt-0.5 text-xs text-ink-faint">
              Contracted units per month. Click any highlighted gap (<Tag>→n</Tag>) to open its pitch workbench, or click a client to inspect scope.
            </p>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-2 pr-4 font-semibold">Client</th>
                {SERVICE_ORDER.map((k) => (
                  <th key={k} className="py-2 pr-3 text-center font-semibold">
                    {SERVICES[k].short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-paper-soft/60">
                  <td className="py-2.5 pr-4 font-medium">
                    <Link href={`/clients/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </td>
                  {SERVICE_ORDER.map((k: ServiceKey) => {
                    const svc = c.services.find((s) => s.key === k);
                    if (!svc || (svc.contracted === 0 && svc.expected === 0)) {
                      return (
                        <td key={k} className="py-2.5 pr-3 text-center text-paper-line">
                          ·
                        </td>
                      );
                    }
                    const adoption = svc.expected > svc.contracted;
                    const behind = svc.contracted > 0 && svc.delivered < svc.contracted;
                    const matchingOpp = opportunities.find(
                      (o) => o.clientId === c.id && o.service === k
                    );
                    const cellKey = `${c.id}:${k}`;
                    const isPicked = selectedOpp && `${selectedOpp.clientId}:${selectedOpp.service}` === cellKey;

                    return (
                      <td key={k} className="py-2.5 pr-3 text-center">
                        {matchingOpp ? (
                          <button
                            type="button"
                            onClick={() => {
                              setFilter("all");
                              setSelectedKey(cellKey);
                            }}
                            className={clsx(
                              "rounded-lg px-2 py-1 transition-all hover:bg-ink hover:text-white",
                              isPicked && "bg-ink text-white shadow-tactile-xs"
                            )}
                          >
                            <span className="tnum font-medium">{svc.contracted || "0"}</span>
                            {adoption && (
                              <span className="tnum ml-0.5 text-[11px] font-semibold">
                                →{svc.expected}
                              </span>
                            )}
                            {behind && <div className="text-[10px] opacity-75">behind</div>}
                          </button>
                        ) : (
                          <div>
                            <span
                              className={
                                svc.contracted > 0 ? "tnum font-medium" : "tnum text-ink-faint"
                              }
                            >
                              {svc.contracted || "0"}
                            </span>
                            {behind && (
                              <div className="text-[10px] text-ink-faint">behind</div>
                            )}
                          </div>
                        )}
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

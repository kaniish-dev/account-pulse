"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ArrowUpRight,
  Copy,
  Check,
  Plus,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Globe,
  ShieldAlert,
} from "lucide-react";
import type { Band, Opportunity } from "@/lib/types";
import type { ClientAuthoritySnapshot, CompetitorBenchmark } from "@/lib/opsTypes";
import { HealthChip, StatTile } from "./ui";

interface ClientMeta {
  id: string;
  name: string;
  industry: string;
  accountManager: string;
  domain: string;
  configuredCompetitors: string[];
}

export function OpportunitiesView({
  all,
  scheduled,
  unscheduled,
  avgReadyLiftPct,
  avgExpectedLiftPct,
  bands,
  clients,
  competitorsByClient,
  authorityByClient,
}: {
  all: Opportunity[];
  scheduled: Opportunity[];
  unscheduled: Opportunity[];
  avgReadyLiftPct: number;
  avgExpectedLiftPct: number;
  bands: Record<string, Band>;
  clients: ClientMeta[];
  competitorsByClient: Record<string, CompetitorBenchmark[]>;
  authorityByClient: Record<string, ClientAuthoritySnapshot>;
}) {
  const router = useRouter();
  const [kindFilter, setKindFilter] = useState<"all" | "Upsell" | "Cross-Sell">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "ready" | "deferred">("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [q, setQ] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Competitor analyzer client selection + inline add state
  const [selectedCompClient, setSelectedCompClient] = useState<string>(
    clients[0]?.id ?? "abcoffee"
  );
  const [compDomain, setCompDomain] = useState("");
  const [compDr, setCompDr] = useState("");
  const [compTraffic, setCompTraffic] = useState("");
  const [compRefDomains, setCompRefDomains] = useState("");
  const [compVisPct, setCompVisPct] = useState("");
  const [savingComp, setSavingComp] = useState(false);
  const [compFeedback, setCompFeedback] = useState<string | null>(null);

  const upsellCount = useMemo(
    () => all.filter((o) => o.opportunityKind === "Upsell").length,
    [all]
  );
  const crossSellCount = useMemo(
    () => all.filter((o) => o.opportunityKind === "Cross-Sell").length,
    [all]
  );
  const compBackedCount = useMemo(
    () => all.filter((o) => o.competitorSignals.length > 0).length,
    [all]
  );

  const filtered = useMemo(() => {
    return all.filter((o) => {
      if (kindFilter !== "all" && o.opportunityKind !== kindFilter) return false;
      if (statusFilter === "ready" && o.blocked) return false;
      if (statusFilter === "deferred" && !o.blocked) return false;
      if (clientFilter !== "all" && o.clientId !== clientFilter) return false;
      if (q.trim()) {
        const needle = q.trim().toLowerCase();
        const hay = [
          o.clientName,
          o.serviceLabel,
          o.currentState,
          o.recommendedPlan,
          o.performanceTrigger,
          ...o.competitorSignals,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [all, kindFilter, statusFilter, clientFilter, q]);

  const activeClientIdForComp =
    clientFilter !== "all" ? clientFilter : selectedCompClient;
  const activeClientMeta =
    clients.find((c) => c.id === activeClientIdForComp) ?? clients[0];
  const activeBenchmarks = competitorsByClient[activeCompId(activeClientIdForComp)] ?? [];
  const activeAuthority = authorityByClient[activeClientIdForComp] ?? null;

  function activeCompId(id: string) {
    return id;
  }

  function handleCopyPitch(o: Opportunity) {
    const key = `${o.clientId}-${o.service}`;
    const lines = [
      `${o.clientName} — ${o.opportunityKind}: ${o.serviceLabel}`,
      `Current state: ${o.currentState}`,
      `Recommended plan: ${o.recommendedPlan}`,
      `Performance trigger: ${o.performanceTrigger}`,
      ...(o.competitorSignals.length > 0
        ? [`Competitor gap: ${o.competitorSignals.join(" | ")}`]
        : []),
      `Proposed expansion: +${o.retainerLiftPct}% vs current retainer (Expected lift: +${o.expectedLiftPct}%)`,
    ];
    navigator.clipboard?.writeText(lines.join("\n"));
    setCopiedId(key);
    setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
  }

  async function handleAddCompetitor(e: React.FormEvent) {
    e.preventDefault();
    if (!compDomain.trim()) return;
    setSavingComp(true);
    setCompFeedback(null);
    try {
      const res = await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_competitor",
          clientId: activeClientIdForComp,
          domain: compDomain.trim(),
          dr: compDr ? Number(compDr) : null,
          estOrganicTraffic: compTraffic ? Number(compTraffic) : null,
          referringDomains: compRefDomains ? Number(compRefDomains) : null,
          visibilityChangePct: compVisPct ? Number(compVisPct) : null,
        }),
      });
      if (!res.ok) throw new Error("Failed to save competitor benchmark");
      setCompDomain("");
      setCompDr("");
      setCompTraffic("");
      setCompRefDomains("");
      setCompVisPct("");
      setCompFeedback(`Added ${compDomain.trim()} benchmark and refreshed opportunity triggers.`);
      router.refresh();
    } catch (err) {
      setCompFeedback(err instanceof Error ? err.message : "Could not add competitor");
    } finally {
      setSavingComp(false);
    }
  }

  return (
    <div className="space-y-7">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Avg ready expansion"
          value={`+${avgReadyLiftPct}% of retainer`}
          sub={`Expected +${avgExpectedLiftPct}% lift · ${scheduled.length} ready plans`}
          emphasis
        />
        <StatTile
          label="Upsell vs Cross-Sell"
          value={`${upsellCount} / ${crossSellCount}`}
          sub={`${upsellCount} Upsells · ${crossSellCount} Cross-sells`}
        />
        <StatTile
          label="Competitor-backed"
          value={`${compBackedCount}`}
          sub="Backed by DR / traffic / gap benchmarks"
        />
        <StatTile
          label="Deferred watch"
          value={`${unscheduled.length}`}
          sub="Held until performance or scope stabilizes"
        />
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-paper-border bg-paper-soft p-1">
              {(["all", "Upsell", "Cross-Sell"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={clsx(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    kindFilter === k
                      ? "bg-white text-ink shadow-tactile-xs"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  {k === "all" ? "All types" : k}
                </button>
              ))}
            </div>

            <div className="flex rounded-xl border border-paper-border bg-paper-soft p-1">
              {(
                [
                  { id: "all", label: "All readiness" },
                  { id: "ready", label: "Ready to pitch" },
                  { id: "deferred", label: "Deferred" },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStatusFilter(s.id)}
                  className={clsx(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    statusFilter === s.id
                      ? "bg-white text-ink shadow-tactile-xs"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <select
              value={clientFilter}
              onChange={(e) => {
                setClientFilter(e.target.value);
                if (e.target.value !== "all") {
                  setSelectedCompClient(e.target.value);
                }
              }}
              className="inp py-1.5 text-xs"
            >
              <option value="all">All clients ({clients.length})</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search plan, gap, or client"
              className="inp py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Opportunities List */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="card p-10 text-center text-sm text-ink-faint">
            No upsell or cross-sell plans match the selected filters.
          </div>
        ) : (
          filtered.map((o) => {
            const key = `${o.clientId}-${o.service}`;
            const band = bands[o.clientId] ?? "green";
            const isCopied = copiedId === key;

            return (
              <div
                key={key}
                className={clsx(
                  "card p-5 transition-shadow hover:shadow-tactile-sm",
                  o.blocked && "opacity-80 bg-paper-soft"
                )}
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={clsx(
                          "rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider",
                          o.opportunityKind === "Upsell"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-purple-100 text-purple-800"
                        )}
                      >
                        {o.opportunityKind}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-ink-faint">
                        Priority {o.priorityScore}/100
                      </span>
                      <HealthChip band={band} />
                      {o.blocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                          <ShieldAlert size={11} /> Deferred
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                          Ready to pitch
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="text-base font-bold tracking-tight text-ink">
                        {o.serviceLabel}
                      </h3>
                      <span className="text-xs text-ink-faint">for</span>
                      <Link
                        href={`/clients/${o.clientId}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline"
                      >
                        {o.clientName}
                        <ArrowUpRight size={13} />
                      </Link>
                      <span className="text-xs text-ink-faint">
                        · AM: {o.accountManager}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="tnum text-lg font-bold text-ink">
                      +{o.retainerLiftPct}% vs retainer
                    </div>
                    <div className="tnum font-mono text-[11px] text-ink-faint">
                      Expected lift: +{o.expectedLiftPct}% vs retainer
                    </div>
                  </div>
                </div>

                {/* Current State -> Recommended Plan */}
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-paper-border bg-paper-soft p-3.5">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                      Current scope &amp; gap
                    </div>
                    <p className="mt-1 text-sm font-medium text-ink">
                      {o.currentState}
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                      <Sparkles size={11} />
                      <span>Recommended expansion plan</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {o.recommendedPlan}
                    </p>
                  </div>
                </div>

                {/* Performance Trigger & Competitor Signals */}
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-paper-border bg-white p-3.5">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                      <TrendingUp size={11} />
                      <span>Performance &amp; delivery trigger</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      {o.performanceTrigger}
                    </p>
                    {o.blocked && o.blockReason && (
                      <p className="mt-1.5 text-xs font-medium text-amber-700">
                        Hold note: {o.blockReason}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-paper-border bg-white p-3.5">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
                      <Target size={11} />
                      <span>Competitor benchmarks &amp; gap signals</span>
                    </div>
                    {o.competitorSignals.length > 0 ? (
                      <ul className="mt-1 space-y-1">
                        {o.competitorSignals.map((sig, i) => (
                          <li
                            key={i}
                            className="text-xs leading-relaxed text-ink-muted"
                          >
                            • {sig}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-ink-faint">
                        No competitor benchmarks logged yet — add a competitor below to quantify the SERP/DR gap.
                      </p>
                    )}
                  </div>
                </div>

                {/* Rationale chips + Footer actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-paper-line pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {o.acceptanceReasons.map((r, i) => (
                      <span
                        key={i}
                        className="rounded-md bg-paper-soft px-2 py-0.5 font-mono text-[10px] text-ink-muted"
                      >
                        {r}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyPitch(o)}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      {isCopied ? <Check size={13} /> : <Copy size={13} />}
                      {isCopied ? "Copied plan" : "Copy plan brief"}
                    </button>
                    <Link
                      href={`/clients/${o.clientId}`}
                      className="btn-primary py-1.5 text-xs"
                    >
                      Open client <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Competitor Intelligence & Benchmark Drawer */}
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-faint">
              <Globe size={13} />
              <span>Competitor gap engine</span>
            </div>
            <h2 className="mt-1 text-base font-bold tracking-tight text-ink">
              Competitor benchmarks powering upsell &amp; cross-sell triggers
            </h2>
            <p className="text-xs text-ink-faint">
              Compare a client&apos;s DR, referring domains, and traffic against direct competitors — adding benchmarks immediately recalibrates recommendations above.
            </p>
          </div>

          <select
            value={activeClientIdForComp}
            onChange={(e) => {
              setSelectedCompClient(e.target.value);
              if (clientFilter !== "all") {
                setClientFilter(e.target.value);
              }
            }}
            className="inp w-full sm:w-56 text-xs"
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Authority baseline + Tracked competitors */}
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-3">
            {activeAuthority && (
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-paper-border bg-paper-soft px-4 py-2.5 text-xs">
                <span className="font-semibold text-ink">
                  {activeClientMeta?.name} baseline:
                </span>
                <span className="font-mono">
                  DA <strong>{activeAuthority.da ?? "—"}</strong>
                </span>
                <span className="font-mono">
                  DR <strong>{activeAuthority.dr ?? "—"}</strong>
                </span>
                <span className="font-mono">
                  Ref domains{" "}
                  <strong>
                    {activeAuthority.referringDomains?.toLocaleString() ?? "—"}
                  </strong>
                </span>
                {activeClientMeta?.configuredCompetitors.length ? (
                  <span className="text-ink-faint">
                    Tracked domains:{" "}
                    {activeClientMeta.configuredCompetitors.join(", ")}
                  </span>
                ) : null}
              </div>
            )}

            {activeBenchmarks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-paper-border p-5 text-center text-xs text-ink-faint">
                No detailed competitor benchmarks saved for {activeClientMeta?.name} yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-paper-border">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-paper-line bg-paper-soft font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                      <th className="px-3.5 py-2">Competitor domain</th>
                      <th className="px-3 py-2 text-right">DR</th>
                      <th className="px-3 py-2 text-right">Est. traffic</th>
                      <th className="px-3 py-2 text-right">Ref domains</th>
                      <th className="px-3 py-2 text-right">Visibility Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line bg-white">
                    {activeBenchmarks.map((b) => (
                      <tr key={b.id}>
                        <td className="px-3.5 py-2 font-semibold text-ink">
                          {b.domain}
                          <div className="text-[10px] font-normal text-ink-faint">
                            {b.source} · {b.capturedAt}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right tnum font-mono">
                          {b.dr ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-right tnum font-mono">
                          {b.estOrganicTraffic?.toLocaleString() ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-right tnum font-mono">
                          {b.referringDomains?.toLocaleString() ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-right tnum font-mono">
                          {b.visibilityChangePct !== null ? (
                            <span
                              className={
                                b.visibilityChangePct >= 0
                                  ? "font-semibold text-emerald-700"
                                  : "text-red-700"
                              }
                            >
                              {b.visibilityChangePct >= 0 ? "+" : ""}
                              {b.visibilityChangePct}%
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Inline Add Competitor Benchmark */}
          <form
            onSubmit={handleAddCompetitor}
            className="rounded-xl border border-paper-border bg-paper-soft p-4 space-y-3"
          >
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-faint">
              Add competitor benchmark for {activeClientMeta?.name}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Competitor domain *
              </label>
              <input
                required
                value={compDomain}
                onChange={(e) => setCompDomain(e.target.value)}
                placeholder="e.g. bluorng.com"
                className="inp text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  DR (0-100)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={compDr}
                  onChange={(e) => setCompDr(e.target.value)}
                  placeholder="48"
                  className="inp text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  Est. organic traffic
                </label>
                <input
                  type="number"
                  min={0}
                  value={compTraffic}
                  onChange={(e) => setCompTraffic(e.target.value)}
                  placeholder="85000"
                  className="inp text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  Referring domains
                </label>
                <input
                  type="number"
                  min={0}
                  value={compRefDomains}
                  onChange={(e) => setCompRefDomains(e.target.value)}
                  placeholder="1200"
                  className="inp text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-muted">
                  Visibility chg %
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={compVisPct}
                  onChange={(e) => setCompVisPct(e.target.value)}
                  placeholder="14.5"
                  className="inp text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingComp || !compDomain.trim()}
              className="btn-primary w-full justify-center py-2 text-xs"
            >
              <Plus size={13} />
              {savingComp ? "Saving benchmark..." : "Add benchmark & recalculate"}
            </button>
            {compFeedback && (
              <p className="text-xs text-ink-muted">{compFeedback}</p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

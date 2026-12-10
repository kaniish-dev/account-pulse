"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Check, AlertTriangle, Sparkles, FileText } from "lucide-react";
import type { Client, DraftKind, ManagerInputs, OutOfScopeRequest } from "@/lib/types";
import {
  forecastClient,
  computeHealth,
  computeWorkload,
  computeGaps,
  clientOpportunities,
  recommendAction,
} from "@/lib/engine";
import { buildDraft } from "@/lib/drafts";
import { formatMoney } from "@/lib/money";
import { HealthChip, Bar, Sparkline, Tag } from "./ui";

const DRAFT_TABS: { key: DraftKind; label: string }[] = [
  { key: "rescue", label: "Rescue plan" },
  { key: "wins", label: "Wins summary" },
  { key: "pitch", label: "Add-on pitch" },
  { key: "scope", label: "Scope note" },
];

export function ClientDetail({ client }: { client: Client }) {
  const [manager, setManager] = useState<ManagerInputs>(client.manager);
  const [requests, setRequests] = useState<OutOfScopeRequest[]>(client.requests);
  const [tab, setTab] = useState<DraftKind>(() => {
    const fc = forecastClient(client);
    const h = computeHealth(client, fc);
    const wl = computeWorkload(client);
    const o = clientOpportunities(client, h.band).find((x) => !x.blocked) ?? null;
    return recommendAction(h.band, wl, o).draftKind;
  });
  const [draftText, setDraftText] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);

  const derived: Client = useMemo(
    () => ({ ...client, manager, requests }),
    [client, manager, requests]
  );

  const forecast = useMemo(() => forecastClient(derived), [derived]);
  const health = useMemo(() => computeHealth(derived, forecast), [derived, forecast]);
  const workload = useMemo(() => computeWorkload(derived), [derived]);
  const gaps = useMemo(() => computeGaps(derived), [derived]);
  const ops = useMemo(() => clientOpportunities(derived, health.band), [derived, health.band]);
  const topOpp = useMemo(() => ops.find((o) => !o.blocked) ?? null, [ops]);
  const rec = useMemo(() => recommendAction(health.band, workload, topOpp), [health.band, workload, topOpp]);

  const view = { client: derived, health, workload, gaps, recommendation: rec, topOpportunity: topOpp };
  const activeTab: DraftKind = tab;
  const draft = useMemo(
    () => buildDraft(view, activeTab, forecast, topOpp),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [derived, activeTab, forecast, topOpp, health.band]
  );
  const shownDraft = draftText ?? draft.body;

  function setInput(key: keyof ManagerInputs, value: number | null) {
    setManager((m) => ({ ...m, [key]: value }));
    setDraftText(null);
  }
  function toggleScope(id: string) {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, inScope: !r.inScope } : r)));
    setDraftText(null);
  }
  function setHours(id: string, h: number) {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, estimatedHours: h } : r)));
  }

  async function record(result: string) {
    await fetch("/api/outcomes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: client.id,
        clientName: client.name,
        action: rec.label,
        result,
        note: `${rec.kind} · health ${health.score}`,
      }),
    }).catch(() => {});
    setRecorded(true);
    setTimeout(() => setRecorded(false), 2500);
  }

  const money = (n: number) => formatMoney(n, client.currency);

  return (
    <div className="animate-fade-in">
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-faint hover:text-ink">
        <ArrowLeft size={15} /> Portfolio
      </Link>

      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className={clsx("accent mt-1 h-12", `accent-${health.band}`)} />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{client.name}</h1>
            <p className="mt-0.5 text-sm text-ink-faint">
              {client.industry} · {client.accountManager} · {money(client.retainer)}/mo
            </p>
            {client.dataSources && (client.dataSources.ga4 || client.dataSources.gsc || client.dataSources.sheet) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {client.dataSources.ga4 && <Tag>GA4 connected</Tag>}
                {client.dataSources.gsc && <Tag>GSC connected</Tag>}
                {client.dataSources.sheet && <Tag>Sheet · {client.dataSources.sheet}</Tag>}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Sparkline points={client.history.slice(-12).map((p) => p.clicks)} width={110} height={34} />
          <div className="text-right">
            <HealthChip band={health.band} />
            <div className="tnum mt-1 text-2xl font-semibold">{health.score}</div>
          </div>
        </div>
      </div>

      {/* Recommendation banner */}
      <div className="mb-6 rounded-xl bg-ink p-5 text-white">
        <div className="flex items-start gap-3">
          <Sparkles size={18} className="mt-0.5 shrink-0" />
          <div>
            <div className="kicker text-white/50">Recommended action</div>
            <div className="mt-1 text-lg font-semibold">{rec.label}</div>
            <p className="mt-1 max-w-2xl text-sm text-white/70">{rec.rationale}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: health + AM inputs */}
        <div className="space-y-6 lg:col-span-3">
          <div className="card card-pad">
            <h3 className="text-sm font-semibold">Health breakdown</h3>
            <p className="mt-0.5 text-xs text-ink-faint">{health.reason}</p>
            <div className="mt-4 space-y-3">
              {health.params.map((p) => (
                <div key={p.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {p.label} <span className="text-ink-faint">· {p.score === null ? p.weight : p.effectiveWeight}%</span>
                    </span>
                    {p.score === null ? <Tag>Not entered</Tag> : <span className="tnum text-ink-faint">{p.score}</span>}
                  </div>
                  <Bar value={p.score ?? 0} />
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad">
            <h3 className="text-sm font-semibold">Account manager inputs</h3>
            <p className="mt-0.5 text-xs text-ink-faint">Change a value to see the score, action and draft update.</p>
            <div className="mt-4 space-y-5">
              {(["relationship", "communication", "commercial"] as (keyof ManagerInputs)[]).map((key) => (
                <div key={key}>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-sm font-medium capitalize">{key}</label>
                    <div className="flex items-center gap-2">
                      <span className="tnum text-sm text-ink-faint">{manager[key] ?? "—"}</span>
                      <button
                        onClick={() => setInput(key, manager[key] === null ? 65 : null)}
                        className="text-[11px] text-ink-faint underline hover:text-ink"
                      >
                        {manager[key] === null ? "set" : "clear"}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={manager[key] ?? 0}
                    disabled={manager[key] === null}
                    onChange={(e) => setInput(key, Number(e.target.value))}
                    className="w-full accent-ink disabled:opacity-30"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: workload + gaps */}
        <div className="space-y-6 lg:col-span-2">
          <div className="card card-pad">
            <h3 className="text-sm font-semibold">Workload this month</h3>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <div className="tnum text-2xl font-semibold">{Math.round(workload.usedPct * 100)}%</div>
                <div className="text-xs text-ink-faint">{workload.usedHours} / {workload.plannedHours} planned hrs</div>
              </div>
              {workload.overPlan ? (
                <span className="chip-red"><AlertTriangle size={12} /> Over plan</span>
              ) : workload.earlyAlert ? (
                <span className="chip-amber">80%+ used</span>
              ) : (
                <span className="chip-green">On plan</span>
              )}
            </div>
            <div className="mt-3"><Bar value={workload.usedHours} max={workload.plannedHours} over={workload.overPlan} /></div>
            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-ink-faint">Unpaid out-of-scope</span>
              <span className="tnum font-semibold">{workload.outOfScopeHours} hrs</span>
            </div>
            {workload.repeatedOutOfScope.length > 0 && (
              <div className="mt-2 rounded-lg bg-paper-muted px-3 py-2 text-xs">
                Repeated request: <span className="font-semibold">{workload.repeatedOutOfScope[0].count}× {workload.repeatedOutOfScope[0].service}</span> — strongest upsell signal.
              </div>
            )}
          </div>

          <div className="card card-pad">
            <h3 className="text-sm font-semibold">Extra requests</h3>
            <p className="mt-0.5 text-xs text-ink-faint">Toggle scope or correct the hours — the workload updates.</p>
            <ul className="mt-3 space-y-2">
              {requests.length === 0 && <li className="text-xs text-ink-faint">No extra requests logged.</li>}
              {requests.map((r) => (
                <li key={r.id} className="rounded-lg border border-paper-line p-2.5">
                  <div className="text-xs">{r.text}</div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <button
                      onClick={() => toggleScope(r.id)}
                      className={clsx("rounded-md px-2 py-0.5 text-[11px] font-medium", r.inScope ? "bg-paper-muted text-ink-muted" : "bg-ink text-white")}
                    >
                      {r.inScope ? "In scope" : "Out of scope"}
                    </button>
                    <div className="flex items-center gap-1 text-[11px] text-ink-faint">
                      <input
                        type="number"
                        min={0}
                        value={r.estimatedHours}
                        onChange={(e) => setHours(r.id, Number(e.target.value))}
                        className="tnum w-12 rounded border border-paper-line px-1 py-0.5 text-right"
                      />
                      hrs
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Service usage & gaps */}
      <div className="mt-6 card card-pad">
        <h3 className="text-sm font-semibold">Service usage and gaps</h3>
        <p className="mt-0.5 max-w-3xl text-xs text-ink-faint">
          A delivery gap means contracted work is behind — it lowers health and is never pitched. An adoption gap is a
          service the evidence says they need but don&apos;t buy — that&apos;s the expansion opportunity.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-2 pr-4 font-semibold">Service</th>
                <th className="py-2 pr-4 font-semibold tnum">Contracted</th>
                <th className="py-2 pr-4 font-semibold tnum">Delivered</th>
                <th className="py-2 pr-4 font-semibold tnum">Expected</th>
                <th className="py-2 font-semibold">Gap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {gaps.map((g) => {
                const svc = derived.services.find((s) => s.key === g.key)!;
                return (
                  <tr key={g.key}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium">{g.label}</div>
                      {svc.evidenceNote && g.kind === "adoption" && (
                        <div className="mt-0.5 max-w-sm text-[11px] text-ink-faint">{svc.evidenceNote}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 tnum text-ink-muted">{g.contracted || "—"}</td>
                    <td className="py-2.5 pr-4 tnum text-ink-muted">{g.contracted ? g.delivered : "—"}</td>
                    <td className="py-2.5 pr-4 tnum text-ink-muted">{g.expected}</td>
                    <td className="py-2.5">
                      {g.kind === "delivery" ? (
                        <span className="chip-red">Behind · {g.gap}</span>
                      ) : g.kind === "adoption" ? (
                        <span className="chip-amber">Opportunity · {g.gap}</span>
                      ) : (
                        <span className="text-xs text-ink-faint">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Draft panel */}
      <div className="mt-6 card">
        <div className="flex items-center gap-2 px-5 py-4">
          <FileText size={16} className="text-ink-faint" />
          <h3 className="text-sm font-semibold">Draft</h3>
          <span className="ml-1 text-xs text-ink-faint">AI writes this from the facts above — rules check it before it goes out.</span>
        </div>
        <div className="hairline" />
        <div className="flex flex-wrap gap-1.5 px-5 pt-4">
          {DRAFT_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => { setTab(t.key); setDraftText(null); }}
              className={clsx(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                tab === t.key ? "bg-ink text-white" : "text-ink-muted hover:bg-paper-muted",
                rec.draftKind === t.key && tab !== t.key && "ring-1 ring-ink/20"
              )}
            >
              {t.label}{rec.draftKind === t.key ? " ·" : ""}
            </button>
          ))}
        </div>
        <div className="px-5 py-4">
          <div className="mb-2 text-xs font-medium text-ink-faint">{draft.title}</div>
          <textarea
            value={shownDraft}
            onChange={(e) => setDraftText(e.target.value)}
            rows={14}
            className="w-full resize-y rounded-lg border border-paper-line bg-paper-soft p-4 font-mono text-[13px] leading-relaxed outline-none focus:border-ink"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink-faint">Record what happened:</span>
            {["accepted", "declined", "saved", "pending"].map((r) => (
              <button key={r} onClick={() => record(r)} className="btn-ghost px-3 py-1.5 text-xs capitalize">{r}</button>
            ))}
            {recorded && <span className="inline-flex items-center gap-1 text-xs font-medium text-ink"><Check size={14} /> Recorded</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

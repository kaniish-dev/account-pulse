"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar as ReBar,
  Legend,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { AlertTriangle, CheckCircle2, Check, X } from "lucide-react";
import type { Client } from "@/lib/types";
import type { WowMomReport } from "@/lib/wowMom";
import type { RedditChannelMetrics } from "@/lib/data/sepDetails";
import { forecastClient } from "@/lib/engine";
import { Bar, HealthMetricTrend, StatTile } from "./ui";
import { useSlidingIndicator } from "./Tactile";

function fmtMonth(m: string) {
  const parts = m.split("-");
  if (parts.length < 2) return m;
  const mo = Number(parts[1]);
  if (!mo || mo < 1 || mo > 12) return m;
  const names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[mo]} ${parts[0].slice(2)}`;
}

type ForecastChannel = "seo" | "geo" | "reddit";

export function ForecastView({
  clients,
  wowMomReports = [],
  redditByClient = {},
}: {
  clients: Client[];
  wowMomReports?: WowMomReport[];
  redditByClient?: Record<string, RedditChannelMetrics>;
}) {
  const [channel, setChannel] = useState<ForecastChannel>("seo");
  const [id, setId] = useState(clients.find((c) => c.id === "costseg") ? "costseg" : clients[0].id);
  const client = clients.find((c) => c.id === id)!;
  const f = useMemo(() => forecastClient(client), [client]);
  const allForecasts = useMemo(() => clients.map((c) => ({ c, f: forecastClient(c) })), [clients]);
  const hasData = client.history.length >= 2;
  const { containerRef, setItemRef, rect } = useSlidingIndicator<HTMLDivElement>(id);
  const chSlider = useSlidingIndicator<HTMLDivElement>(channel);

  const data = useMemo(() => {
    type ChartRow = {
      month: string;
      label: string;
      actual: number | null;
      predicted: number | null;
      bandLower: number | null;
      bandSpan: number | null;
    };
    const recent = client.history.slice(-18);
    const checkMap = new Map(f.checks.map((c) => [c.month, c]));
    const rows: ChartRow[] = recent.map((p) => {
      const chk = checkMap.get(p.month);
      return {
        month: p.month,
        label: fmtMonth(p.month),
        actual: p.clicks,
        predicted: chk ? chk.predicted : null,
        bandLower: chk ? chk.lower : null,
        bandSpan: chk ? chk.upper - chk.lower : null,
      };
    });
    rows.push({
      month: f.nextMonth,
      label: fmtMonth(f.nextMonth),
      actual: null,
      predicted: f.forecast,
      bandLower: f.lower,
      bandSpan: f.upper - f.lower,
    });
    return rows;
  }, [client, f]);

  const last6 = f.checks.slice(-6);

  // GEO / AI KPIs for selected client (from WOW/MOM AI & LLM section + genAiRows)
  const clientReports = wowMomReports.filter((r) => r.clientId === id);
  const aiReport =
    clientReports.find((r) => r.kpis.some((k) => k.section === "AI & LLM")) ??
    clientReports[0] ??
    null;
  const aiKpis = (aiReport?.kpis ?? []).filter((k) => k.section === "AI & LLM");
  const genAiRows = aiReport?.genAiRows ?? [];
  const geoChartData = useMemo(() => {
    if (aiKpis.length > 0) {
      return aiKpis.map((k) => {
        const prev = k.previousValue ?? 0;
        const curr = k.currentValue ?? 0;
        const growth = prev > 0 ? Math.max(-0.2, Math.min(0.45, (curr - prev) / prev)) : 0.1;
        const projected = Math.max(0, Math.round(curr * (1 + growth * 0.75)));
        return {
          metric: k.metric.length > 22 ? `${k.metric.slice(0, 22)}…` : k.metric,
          Previous: prev,
          Current: curr,
          "Projected Next": projected,
        };
      });
    }
    return genAiRows.map((g) => ({
      metric: g.sourceOrPage.length > 22 ? `${g.sourceOrPage.slice(0, 22)}…` : g.sourceOrPage,
      Previous: g.prevImpressions,
      Current: g.currImpressions,
      "Projected Next": Math.round(g.currImpressions * 1.12),
    }));
  }, [aiKpis, genAiRows]);

  const redditStats = redditByClient[id] ?? null;

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Channel Selector: SEO | GEO | Reddit */}
        <div
          ref={chSlider.containerRef}
          className="relative inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-paper-border bg-white p-1.5"
        >
          {chSlider.rect.ready && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-ink shadow-tactile-xs"
              style={{
                width: `${chSlider.rect.width}px`,
                height: `${chSlider.rect.height}px`,
                transform: `translate3d(${chSlider.rect.left}px, ${chSlider.rect.top}px, 0)`,
                transition:
                  "transform 400ms cubic-bezier(0.34, 1.56, 0.64, 1), width 300ms cubic-bezier(0.34, 1.56, 0.64, 1), height 300ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            />
          )}
          {([
            { key: "seo", label: "SEO Performance" },
            { key: "geo", label: "GEO / AI Performance" },
            { key: "reddit", label: "Reddit Performance" },
          ] as const).map((t) => (
            <button
              key={t.key}
              ref={chSlider.setItemRef(t.key)}
              type="button"
              onClick={() => setChannel(t.key)}
              className={clsx(
                "relative z-10 rounded-xl px-4 py-2 text-xs font-semibold transition-colors",
                channel === t.key ? "text-white" : "text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Client selector */}
        <div ref={containerRef} className="relative inline-flex flex-wrap gap-1.5 rounded-2xl border border-paper-border bg-white p-1.5">
          {rect.ready && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-ink shadow-tactile-xs"
              style={{
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
                transition:
                  "transform 400ms cubic-bezier(0.34, 1.56, 0.64, 1), width 300ms cubic-bezier(0.34, 1.56, 0.64, 1), height 300ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            />
          )}
          {clients.map((c) => (
            <button
              key={c.id}
              ref={setItemRef(c.id)}
              onClick={() => setId(c.id)}
              className={clsx(
                "relative z-10 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                c.id === id ? "text-white" : "text-ink-muted hover:text-ink"
              )}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {channel === "seo" && (<>
      {!hasData && (
        <div className="card card-pad">
          <div className="mx-auto max-w-md py-10 text-center">
            <h3 className="text-base font-bold tracking-[-0.02em]">{client.name} — not enough history yet</h3>
            <p className="mt-1.5 text-sm text-ink-faint">
              No monthly data is loaded for this client. Upload the KPI sheet or connect GA4 / Search Console on
              the client&apos;s onboarding, then the self-correcting forecast appears here (it needs about a year of data).
            </p>
            <a href="/onboarding" className="btn-ghost mt-4 inline-flex">Go to onboarding</a>
          </div>
        </div>
      )}

      {hasData && (<>
      {/* Chart card */}
      <div className="card card-pad">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold tracking-[-0.02em]">{client.name} — organic clicks, forecast one month ahead</h3>
            <p className="mt-1 text-xs text-ink-faint">
              Forecast for <span className="font-mono font-semibold text-ink">{fmtMonth(f.nextMonth)}</span>:{" "}
              <span className="tnum font-bold text-ink">{f.forecast.toLocaleString()}</span>{" "}
              <span className="font-mono text-ink-faint">90% range {f.lower.toLocaleString()}–{f.upper.toLocaleString()}</span>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            {f.reliable ? (
              <span className="chip-green"><CheckCircle2 size={12} /> Range reliable</span>
            ) : (
              <span className="chip-red"><AlertTriangle size={12} /> Range unreliable</span>
            )}
            {f.driftDetected && <span className="chip-amber">Drift detected · {f.driftMonth && fmtMonth(f.driftMonth)}</span>}
          </div>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid stroke="#efefef" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#737373" }} tickLine={false} axisLine={{ stroke: "#e5e5e5" }} interval="preserveStartEnd" minTickGap={18} />
              <YAxis tick={{ fontSize: 11, fill: "#737373" }} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip
                contentStyle={{
                  fontSize: 12,
                  borderRadius: 12,
                  border: "1.5px solid #0a0a0a",
                  boxShadow: "3px 3px 0px #0a0a0a",
                  backgroundColor: "#ffffff",
                }}
                formatter={(val: unknown, name: unknown): [string, string] => {
                  const key = String(name);
                  const labels: Record<string, string> = { actual: "Actual", predicted: "Forecast", bandLower: "Range floor", bandSpan: "Range" };
                  const label = labels[key] ?? key;
                  if (val === null || val === undefined) return ["—", label];
                  return [typeof val === "number" ? val.toLocaleString() : String(val), label];
                }}
              />
              <Area dataKey="bandLower" stackId="band" stroke="none" fill="transparent" isAnimationActive={false} connectNulls={false} />
              <Area dataKey="bandSpan" stackId="band" stroke="none" fill="#0a0a0a" fillOpacity={0.08} isAnimationActive={false} connectNulls={false} />
              <ReferenceLine y={client.monthlyTarget} stroke="#a1a1aa" strokeDasharray="2 3" label={{ value: "target", fontSize: 10, fill: "#737373", position: "insideTopRight" }} />
              {f.driftMonth && <ReferenceLine x={fmtMonth(f.driftMonth)} stroke="#0a0a0a" strokeDasharray="4 3" label={{ value: "drift", fontSize: 10, fill: "#0a0a0a", position: "top" }} />}
              <Line dataKey="actual" stroke="#0a0a0a" strokeWidth={2.2} dot={false} isAnimationActive={false} connectNulls />
              <Line dataKey="predicted" stroke="#737373" strokeWidth={1.75} strokeDasharray="5 3" dot={false} isAnimationActive={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 flex flex-wrap gap-4 font-mono text-[11px] text-ink-faint">
          <span className="inline-flex items-center gap-1.5"><span className="h-[2px] w-4 bg-ink" /> Actual</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-[2px] w-4 border-t-2 border-dashed border-ink-faint" /> Forecast</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 bg-ink/10" /> 90% range</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-[2px] w-4 border-t border-dashed border-ink-muted" /> Target</span>
        </div>
      </div>

      {/* Reliability + drift note */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad">
          <h3 className="text-base font-bold tracking-[-0.02em]">Model weights for next month</h3>
          <p className="mt-0.5 text-xs text-ink-faint">Model contribution based on recent forecast accuracy.</p>
          <div className="mt-4 space-y-3.5">
            {f.weights.map((w) => (
              <div key={w.key}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold">{w.label}</span>
                  <span className="tnum text-ink-faint">{Math.round(w.weight * 100)}% · MAE {w.mae.toLocaleString()}</span>
                </div>
                <Bar value={w.weight * 100} />
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] leading-snug text-ink-faint">{f.driftReason}</p>
        </div>

        <div className="card card-pad">
          <h3 className="text-base font-bold tracking-[-0.02em]">Last six forecasts checked</h3>
          <p className="mt-0.5 text-xs text-ink-faint">{f.reliabilityReason}</p>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-1.5 font-semibold">Month</th>
                <th className="py-1.5 font-semibold tnum">Actual</th>
                <th className="py-1.5 font-semibold tnum">Forecast</th>
                <th className="py-1.5 font-semibold tnum">Error</th>
                <th className="py-1.5 font-semibold">In range</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {last6.map((c) => (
                <tr key={c.month}>
                  <td className="py-2 font-medium">{fmtMonth(c.month)}</td>
                  <td className="py-2 tnum text-ink-muted">{c.actual.toLocaleString()}</td>
                  <td className="py-2 tnum text-ink-muted">{c.predicted.toLocaleString()}</td>
                  <td className="py-2 tnum text-ink-muted">{(c.absPctError * 100).toFixed(1)}%</td>
                  <td className="py-2">{c.inRange ? <Check size={14} /> : <X size={14} className="text-ink" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>)}

      {/* Accuracy across all clients */}
      <div className="card card-pad">
        <h3 className="text-base font-bold tracking-[-0.02em]">Accuracy across all clients</h3>
        <p className="mt-0.5 max-w-3xl text-xs text-ink-faint">
          Comparing active forecast accuracy against baseline across all accounts.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-2.5 pr-4 font-semibold">Client</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Self-correcting</th>
                <th className="py-2.5 pr-4 font-semibold tnum">Equal-weight</th>
                <th className="py-2.5 pr-4 font-semibold">In use</th>
                <th className="py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {allForecasts.map(({ c, f: ff }) => (
                <tr
                  key={c.id}
                  className={clsx("cursor-pointer transition-colors hover:bg-paper-soft", c.id === id && "bg-paper-soft")}
                  onClick={() => setId(c.id)}
                >
                  <td className="py-2.5 pr-4 font-semibold">{c.name}</td>
                  <td className="py-2.5 pr-4 tnum">{(ff.wape * 100).toFixed(1)}%</td>
                  <td className="py-2.5 pr-4 tnum text-ink-faint">{(ff.baselineWape * 100).toFixed(1)}%</td>
                  <td className="py-2.5 pr-4 text-xs">{ff.usingCorrection ? "Self-correcting" : "Equal-weight"}</td>
                  <td className="py-2.5">
                    {ff.driftDetected ? <span className="chip-amber">Drift</span> : ff.reliable ? <span className="chip-green">Reliable</span> : <span className="chip-red">Unreliable</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>)}

      {/* TAB: GEO / AI PERFORMANCE FORECAST */}
      {channel === "geo" && (
        <div className="space-y-6">
          {geoChartData.length === 0 ? (
            <div className="card card-pad py-12 text-center">
              <div className="text-base font-bold text-ink">
                {client.name} — Insufficient GEO / AI Data
              </div>
              <p className="mt-1.5 text-xs text-ink-faint">
                No AI Overview, Gen AI Clicks, or LLM referral metrics are loaded in {client.name}&apos;s active SEP/WOW sheet yet.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(aiKpis.length > 0 ? aiKpis.slice(0, 4) : []).map((k, idx) => {
                  const prev = k.previousValue ?? 0;
                  const curr = k.currentValue ?? 0;
                  const growth = prev > 0 ? Math.max(-0.2, Math.min(0.45, (curr - prev) / prev)) : 0.1;
                  const proj = Math.max(0, Math.round(curr * (1 + growth * 0.75)));
                  return (
                    <StatTile
                      key={k.metric}
                      label={k.metric}
                      value={`${proj.toLocaleString()} (Proj.)`}
                      sub={`Now: ${curr.toLocaleString()} · Prev: ${prev.toLocaleString()}`}
                      trend={k.pctChange}
                      emphasis={idx === 0}
                    />
                  );
                })}
                {aiKpis.length === 0 && genAiRows.slice(0, 4).map((g, idx) => (
                  <StatTile
                    key={g.sourceOrPage}
                    label={`GEN AI: ${g.sourceOrPage}`}
                    value={`${Math.round(g.currImpressions * 1.12).toLocaleString()} imp`}
                    sub={`Clicks: ${g.prevClicks} → ${g.currClicks}`}
                    emphasis={idx === 0}
                  />
                ))}
              </div>

              <div className="card card-pad">
                <div className="kicker">Generative Engine Optimization Forecast</div>
                <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                  {client.name} — GEO / AI Search Trajectory (Previous vs Current vs Next Period Forecast)
                </h3>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={geoChartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid stroke="#efefef" vertical={false} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11, fill: "#525252" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#525252" }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <ReBar dataKey="Previous" fill="#A3A3A3" radius={[4, 4, 0, 0]} />
                      <ReBar dataKey="Current" fill="#0A0A0A" radius={[4, 4, 0, 0]} />
                      <ReBar dataKey="Projected Next" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: REDDIT PERFORMANCE FORECAST */}
      {channel === "reddit" && (
        <div className="space-y-6">
          {!redditStats || !redditStats.contracted ? (
            <div className="card card-pad py-12 text-center">
              <div className="text-base font-bold text-ink">
                {client.name} — Reddit Marketing Not Contracted
              </div>
              <p className="mt-1.5 text-xs text-ink-faint">
                {redditStats?.notes ?? "Reddit / Forum marketing is not part of this client's current monthly scope."}
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile
                  label="Threads Live"
                  value={redditStats.threadsLive}
                  sub={`Monthly target: ${redditStats.threadsPlannedMonthly}/mo (${redditStats.threadsRemoved} removed)`}
                  emphasis
                />
                <StatTile
                  label="Comments Live"
                  value={redditStats.commentsLive}
                  sub={`Monthly target: ${redditStats.commentsPlannedMonthly}/mo (${redditStats.commentsRemoved} removed)`}
                />
                <StatTile
                  label="Next Month Thread Proj."
                  value={`${redditStats.threadsPlannedMonthly} threads`}
                  sub="At contracted cadence"
                />
                <StatTile
                  label="Next Month Comment Proj."
                  value={`${redditStats.commentsPlannedMonthly} comments`}
                  sub={`${redditStats.topCommunities.length} target subreddits`}
                />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="card card-pad">
                  <div className="kicker">Reddit Delivery &amp; Cadence Trajectory</div>
                  <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                    {client.name} — Monthly Threads &amp; Comments vs Target
                  </h3>
                  {redditStats.monthlyHistory.length === 0 ? (
                    <div className="py-10 text-center text-xs text-ink-faint">
                      {redditStats.notes}
                    </div>
                  ) : (
                    <div className="mt-4 h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={[
                            ...redditStats.monthlyHistory.map((m) => ({
                              month: fmtMonth(m.month),
                              "Comments Live": m.commentsLive,
                              "Comments Target": m.commentsTarget,
                              "Threads Live": m.threadsLive,
                            })),
                            {
                              month: `${fmtMonth(f.nextMonth)} (Proj.)`,
                              "Comments Live": redditStats.commentsPlannedMonthly,
                              "Comments Target": redditStats.commentsPlannedMonthly,
                              "Threads Live": redditStats.threadsPlannedMonthly,
                            },
                          ]}
                          margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                        >
                          <CartesianGrid stroke="#efefef" vertical={false} />
                          <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#525252" }} />
                          <YAxis tick={{ fontSize: 11, fill: "#525252" }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <ReBar dataKey="Comments Target" fill="#D4D4D4" radius={[4, 4, 0, 0]} />
                          <ReBar dataKey="Comments Live" fill="#0A0A0A" radius={[4, 4, 0, 0]} />
                          <ReBar dataKey="Threads Live" fill="#16A34A" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="card card-pad flex flex-col justify-between">
                  <div>
                    <div className="kicker">Active Subreddits &amp; Signal Notes</div>
                    <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                      Community Footprint ({client.name})
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {redditStats.topCommunities.map((sub) => (
                        <span
                          key={sub}
                          className="rounded-lg border border-paper-border bg-paper-soft px-3 py-1 font-mono text-xs font-semibold text-ink"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                    <p className="mt-4 rounded-xl border border-paper-border bg-paper-soft p-3.5 text-xs leading-relaxed text-ink-soft">
                      {redditStats.notes}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-paper-line pt-3 font-mono text-xs text-ink-faint">
                    <span>Retention rate (live vs posted)</span>
                    <HealthMetricTrend
                      value={
                        redditStats.commentsLive + redditStats.commentsRemoved > 0
                          ? Math.round(
                              (redditStats.commentsLive /
                                (redditStats.commentsLive + redditStats.commentsRemoved)) *
                                100
                            )
                          : null
                      }
                      unit="%"
                      badge
                      label="live"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

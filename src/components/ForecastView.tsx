"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import {
  ResponsiveContainer,
  ComposedChart,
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
import { forecastClient } from "@/lib/engine";
import { Bar } from "./ui";

function fmtMonth(m: string) {
  const parts = m.split("-");
  if (parts.length < 2) return m;
  const mo = Number(parts[1]);
  if (!mo || mo < 1 || mo > 12) return m;
  const names = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[mo]} ${parts[0].slice(2)}`;
}

export function ForecastView({ clients }: { clients: Client[] }) {
  const [id, setId] = useState(clients.find((c) => c.id === "kestrel") ? "kestrel" : clients[0].id);
  const client = clients.find((c) => c.id === id)!;
  const f = useMemo(() => forecastClient(client), [client]);
  const allForecasts = useMemo(() => clients.map((c) => ({ c, f: forecastClient(c) })), [clients]);
  const hasData = client.history.length >= 2;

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

  return (
    <div className="animate-fade-in space-y-6">
      {/* Client selector */}
      <div className="flex flex-wrap gap-1.5">
        {clients.map((c) => (
          <button
            key={c.id}
            onClick={() => setId(c.id)}
            className={clsx(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              c.id === id ? "bg-ink text-white" : "border border-paper-line bg-white text-ink-muted hover:bg-paper-muted"
            )}
          >
            {c.name}
          </button>
        ))}
      </div>

      {!hasData && (
        <div className="card card-pad">
          <div className="mx-auto max-w-md py-10 text-center">
            <h3 className="text-sm font-semibold">{client.name} — not enough history yet</h3>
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
            <h3 className="text-sm font-semibold">{client.name} — organic clicks, forecast one month ahead</h3>
            <p className="mt-0.5 text-xs text-ink-faint">
              Forecast for <span className="font-medium">{fmtMonth(f.nextMonth)}</span>:{" "}
              <span className="tnum font-semibold">{f.forecast.toLocaleString()}</span>{" "}
              <span className="text-ink-faint">90% range {f.lower.toLocaleString()}–{f.upper.toLocaleString()}</span>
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
              <CartesianGrid stroke="#f0f0f0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#737373" }} tickLine={false} axisLine={{ stroke: "#e4e4e7" }} interval="preserveStartEnd" minTickGap={18} />
              <YAxis tick={{ fontSize: 11, fill: "#737373" }} tickLine={false} axisLine={false} width={48} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 10, border: "1px solid #e4e4e7", boxShadow: "0 4px 16px -2px rgb(0 0 0 / 0.1)" }}
                formatter={(val: unknown, name: unknown): [string, string] => {
                  const key = String(name);
                  const labels: Record<string, string> = { actual: "Actual", predicted: "Forecast", bandLower: "Range floor", bandSpan: "Range" };
                  const label = labels[key] ?? key;
                  if (val === null || val === undefined) return ["—", label];
                  return [typeof val === "number" ? val.toLocaleString() : String(val), label];
                }}
              />
              {/* 90% range band (stacked areas) */}
              <Area dataKey="bandLower" stackId="band" stroke="none" fill="transparent" isAnimationActive={false} connectNulls={false} />
              <Area dataKey="bandSpan" stackId="band" stroke="none" fill="#0a0a0a" fillOpacity={0.08} isAnimationActive={false} connectNulls={false} />
              <ReferenceLine y={client.monthlyTarget} stroke="#a1a1aa" strokeDasharray="2 3" label={{ value: "target", fontSize: 10, fill: "#a1a1aa", position: "insideTopRight" }} />
              {f.driftMonth && <ReferenceLine x={fmtMonth(f.driftMonth)} stroke="#0a0a0a" strokeDasharray="4 3" label={{ value: "drift", fontSize: 10, fill: "#0a0a0a", position: "top" }} />}
              <Line dataKey="actual" stroke="#0a0a0a" strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
              <Line dataKey="predicted" stroke="#737373" strokeWidth={1.75} strokeDasharray="5 3" dot={false} isAnimationActive={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-ink-faint">
          <span className="inline-flex items-center gap-1.5"><span className="h-[2px] w-4 bg-ink" /> Actual</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-[2px] w-4 border-t-2 border-dashed border-ink-faint" /> Forecast</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 bg-ink/10" /> 90% range</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-[2px] w-4 border-t border-dashed border-ink-muted" /> Target</span>
        </div>
      </div>

      {/* Reliability + drift note */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card card-pad">
          <h3 className="text-sm font-semibold">Model weights for next month</h3>
          <p className="mt-0.5 text-xs text-ink-faint">Each model&apos;s weight ∝ 1 / its recent error. The tool reweights every month.</p>
          <div className="mt-4 space-y-3">
            {f.weights.map((w) => (
              <div key={w.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{w.label}</span>
                  <span className="tnum text-ink-faint">{Math.round(w.weight * 100)}% · MAE {w.mae.toLocaleString()}</span>
                </div>
                <Bar value={w.weight * 100} />
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-snug text-ink-faint">{f.driftReason}</p>
        </div>

        <div className="card card-pad">
          <h3 className="text-sm font-semibold">Last six forecasts checked</h3>
          <p className="mt-0.5 text-xs text-ink-faint">{f.reliabilityReason}</p>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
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
                  <td className="py-1.5">{fmtMonth(c.month)}</td>
                  <td className="py-1.5 tnum text-ink-muted">{c.actual.toLocaleString()}</td>
                  <td className="py-1.5 tnum text-ink-muted">{c.predicted.toLocaleString()}</td>
                  <td className="py-1.5 tnum text-ink-muted">{(c.absPctError * 100).toFixed(1)}%</td>
                  <td className="py-1.5">{c.inRange ? <Check size={14} /> : <X size={14} className="text-ink" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </>)}

      {/* Accuracy across all clients */}
      <div className="card card-pad">
        <h3 className="text-sm font-semibold">Accuracy across all clients</h3>
        <p className="mt-0.5 max-w-3xl text-xs text-ink-faint">
          The self-correcting forecast is compared with a plain equal-weight average each month. Whichever had the lower
          error over the last six months is the one in use — so a correction is kept only when it has earned it.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-paper-line text-left text-[11px] uppercase tracking-wider text-ink-faint">
                <th className="py-2 pr-4 font-semibold">Client</th>
                <th className="py-2 pr-4 font-semibold tnum">Self-correcting</th>
                <th className="py-2 pr-4 font-semibold tnum">Equal-weight</th>
                <th className="py-2 pr-4 font-semibold">In use</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line">
              {allForecasts.map(({ c, f: ff }) => (
                <tr key={c.id} className={clsx("cursor-pointer hover:bg-paper-soft", c.id === id && "bg-paper-soft")} onClick={() => setId(c.id)}>
                  <td className="py-2.5 pr-4 font-medium">{c.name}</td>
                  <td className="py-2.5 pr-4 tnum">{(ff.wape * 100).toFixed(1)}%</td>
                  <td className="py-2.5 pr-4 tnum text-ink-faint">{(ff.baselineWape * 100).toFixed(1)}%</td>
                  <td className="py-2.5 pr-4">{ff.usingCorrection ? "Self-correcting" : "Equal-weight"}</td>
                  <td className="py-2.5">
                    {ff.driftDetected ? <span className="chip-amber">Drift</span> : ff.reliable ? <span className="chip-green">Reliable</span> : <span className="chip-red">Unreliable</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

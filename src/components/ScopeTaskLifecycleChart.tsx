"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TaskLifecycleItem } from "@/lib/impactTimeline";

export default function ScopeTaskLifecycleChart({
  items,
}: {
  items: TaskLifecycleItem[];
}) {
  if (items.length === 0) return null;

  const chartHeight = Math.max(210, items.length * 62);
  const data = items.map((item) => ({
    ...item,
    upliftDisplayLabel: item.clientImplemented
      ? `+${item.projectedUpliftPct}% (+${item.projectedMonthlyClicksGain.toLocaleString()}/mo live)`
      : `+${item.projectedUpliftPct}% (+${item.projectedMonthlyClicksGain.toLocaleString()}/mo if live)`,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Graph 1: Task Aging & Client Implementation Status */}
      <div className="rounded-xl border border-paper-border bg-paper-soft/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Graphical Task Aging &amp; Client Push Status
            </div>
            <h4 className="mt-0.5 text-sm font-bold text-ink">
              Days Open Since SEO Delivery (Delivered → Implemented vs Pending)
            </h4>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px]">
            <span className="inline-flex items-center gap-1 text-[#B45309]">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" />
              Pending Client Push
            </span>
            <span className="inline-flex items-center gap-1 text-[#15803D]">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#16A34A]" />
              Implemented
            </span>
          </div>
        </div>

        <div className="mt-3 w-full" style={{ height: `${chartHeight}px` }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 8, right: 120, left: 10, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 10, fill: "#525252" }}
                unit="d"
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={155}
                tick={{ fontSize: 10, fill: "#0A0A0A" }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 10,
                  border: "1px solid #0A0A0A",
                  fontSize: 11,
                  fontFamily: "JetBrains Mono, monospace",
                }}
                formatter={(_value: number, _name: string, props) => {
                  const row = props?.payload as TaskLifecycleItem | undefined;
                  if (!row) return ["", ""];
                  return [
                    `${row.daysOpen} days (${row.clientImplemented ? `Implemented ${row.clientImplementedDate}` : "Not Implemented Yet"})`,
                    `Delivered: ${row.seoDeliveredDate ?? "Pending"}`,
                  ];
                }}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as TaskLifecycleItem | undefined;
                  return row ? `${row.taskName} (${row.category})` : "";
                }}
              />
              <Bar dataKey="daysOpen" name="Days Open" radius={[0, 6, 6, 0]} barSize={24}>
                {data.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={
                      entry.clientImplemented
                        ? "#16A34A"
                        : entry.daysOpen >= 21
                          ? "#DC2626"
                          : "#F59E0B"
                    }
                  />
                ))}
                <LabelList
                  dataKey="openStatusLabel"
                  position="right"
                  style={{ fontSize: 10, fill: "#262626", fontFamily: "JetBrains Mono, monospace" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Graph 2: Projected Improvement If Client Implements */}
      <div className="rounded-xl border border-paper-border bg-paper-soft/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Projection Impact Potential
            </div>
            <h4 className="mt-0.5 text-sm font-bold text-ink">
              Projected Monthly Click Improvement (+Clicks/mo &amp; +%)
            </h4>
          </div>
          <div className="flex items-center gap-3 font-mono text-[10px]">
            <span className="inline-flex items-center gap-1 text-[#1D4ED8]">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#2563EB]" />
              Projected Gain if Live
            </span>
            <span className="inline-flex items-center gap-1 text-[#15803D]">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#16A34A]" />
              Implemented Gain
            </span>
          </div>
        </div>

        <div className="mt-3 w-full" style={{ height: `${chartHeight}px` }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 8, right: 155, left: 10, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 10, fill: "#525252" }}
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={155}
                tick={{ fontSize: 10, fill: "#0A0A0A" }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 10,
                  border: "1px solid #0A0A0A",
                  fontSize: 11,
                  fontFamily: "JetBrains Mono, monospace",
                }}
                formatter={(_value: number, _name: string, props) => {
                  const row = props?.payload as TaskLifecycleItem | undefined;
                  if (!row) return ["", ""];
                  return [
                    `+${row.projectedMonthlyClicksGain.toLocaleString()} clicks/mo (+${row.projectedUpliftPct}%)`,
                    row.clientImplemented ? "Implemented Impact" : "Unlockable if Implemented",
                  ];
                }}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as TaskLifecycleItem | undefined;
                  return row ? `${row.taskName} (${row.category})` : "";
                }}
              />
              <Bar
                dataKey="projectedMonthlyClicksGain"
                name="Projected Monthly Clicks Gain"
                radius={[0, 6, 6, 0]}
                barSize={24}
              >
                {data.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={entry.clientImplemented ? "#16A34A" : "#2563EB"}
                  />
                ))}
                <LabelList
                  dataKey="upliftDisplayLabel"
                  position="right"
                  style={{ fontSize: 10, fill: "#1E3A8A", fontFamily: "JetBrains Mono, monospace" }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

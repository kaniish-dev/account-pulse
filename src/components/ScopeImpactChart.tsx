"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ImpactTimelinePoint } from "@/lib/impactTimeline";

export default function ScopeImpactChart({
  points,
  markers = [],
  showImpressions = true,
}: {
  points: ImpactTimelinePoint[];
  markers?: { date: string; label: string; taskName: string }[];
  showImpressions?: boolean;
}) {
  return (
    <div className="mt-4 h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 22, right: 22, left: 4, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#525252" }}
            minTickGap={24}
          />
          <YAxis
            yAxisId="clicks"
            tick={{ fontSize: 11, fill: "#0A0A0A" }}
            width={52}
          />
          {showImpressions && (
            <YAxis
              yAxisId="impr"
              orientation="right"
              tick={{ fontSize: 11, fill: "#2563EB" }}
              width={58}
            />
          )}
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: "1px solid #0A0A0A",
              fontSize: 12,
              fontFamily: "JetBrains Mono, monospace",
            }}
            formatter={(value: number, name: string) => [
              Number(value).toLocaleString(),
              name,
            ]}
            labelFormatter={(label, payload) => {
              const row = payload?.[0]?.payload as ImpactTimelinePoint | undefined;
              if (!row) return String(label);
              const phaseLabel =
                row.phase === "pre-onboarding"
                  ? "Pre-Onboarding"
                  : row.phase === "post-impl"
                    ? "Post-Implementation"
                    : "Pre-Implementation";
              const ev = row.events.length > 0 ? ` · Live: ${row.events.join(", ")}` : "";
              return `${row.date} (${phaseLabel})${ev}`;
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {markers.map((m, idx) => (
            <ReferenceLine
              key={`${m.date}-${idx}`}
              x={m.date}
              yAxisId="clicks"
              stroke="#16A34A"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: m.taskName.slice(0, 16),
                position: "insideTopLeft",
                fill: "#16A34A",
                fontSize: 10,
              }}
            />
          ))}
          <Line
            yAxisId="clicks"
            type="monotone"
            dataKey="clicks"
            name="GSC Clicks"
            stroke="#0A0A0A"
            strokeWidth={2.5}
            dot={{ r: 2.5, fill: "#0A0A0A" }}
            activeDot={{ r: 5 }}
          />
          {showImpressions && (
            <Line
              yAxisId="impr"
              type="monotone"
              dataKey="impressions"
              name="GSC Impressions"
              stroke="#2563EB"
              strokeWidth={2}
              strokeDasharray="5 3"
              dot={false}
              activeDot={{ r: 4 }}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

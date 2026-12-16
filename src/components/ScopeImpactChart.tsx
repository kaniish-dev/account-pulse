"use client";

import {
  Bar as ReBar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ScopeImpactChartRow {
  name: string;
  "GSC Clicks (Pre 14d)": number;
  "GSC Clicks (Post 14d)": number;
  "GA Sessions (Pre 14d)": number;
  "GA Sessions (Post 14d)": number;
}

export default function ScopeImpactChart({ data }: { data: ScopeImpactChartRow[] }) {
  return (
    <div className="mt-4 h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#525252" }} />
          <YAxis tick={{ fontSize: 11, fill: "#525252" }} />
          <Tooltip
            contentStyle={{
              borderRadius: 10,
              border: "1px solid #0A0A0A",
              fontSize: 12,
              fontFamily: "JetBrains Mono, monospace",
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <ReBar dataKey="GSC Clicks (Pre 14d)" fill="#A3A3A3" radius={[4, 4, 0, 0]} />
          <ReBar dataKey="GSC Clicks (Post 14d)" fill="#0A0A0A" radius={[4, 4, 0, 0]} />
          <ReBar dataKey="GA Sessions (Pre 14d)" fill="#D4D4D4" radius={[4, 4, 0, 0]} />
          <ReBar dataKey="GA Sessions (Post 14d)" fill="#16A34A" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

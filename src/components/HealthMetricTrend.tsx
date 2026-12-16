import clsx from "clsx";
import { formatMetricTrend } from "@/lib/trends";

export interface HealthMetricTrendProps {
  value: number | string | null | undefined;
  unit?: string;
  decimals?: number;
  badge?: boolean;
  indicatorStyle?: "arrow" | "triangle";
  label?: string;
  className?: string;
}

/**
 * Reusable conditional trend formatter & badge for Client Health metrics:
 * - Positive (> 0): #16A34A (text-green-600) + optional #DCFCE7 (bg-green-100), leading "+", ↑/▲
 * - Negative (< 0): #DC2626 (text-red-600) + optional #FEE2E2 (bg-red-100), leading "-", ↓/▼
 * - Neutral / 0 / missing (0, null, undefined, "N/A"): #6B7280 (text-gray-500), "0%" or "—"
 */
export function HealthMetricTrend({
  value,
  unit = "%",
  decimals,
  badge = false,
  indicatorStyle = "arrow",
  label,
  className,
}: HealthMetricTrendProps) {
  const trend = formatMetricTrend(value, { unit, decimals, indicatorStyle });

  const colorClasses =
    trend.direction === "up"
      ? badge
        ? "bg-[#DCFCE7] text-[#16A34A] border border-[#16A34A]/20"
        : "text-[#16A34A]"
      : trend.direction === "down"
        ? badge
          ? "bg-[#FEE2E2] text-[#DC2626] border border-[#DC2626]/20"
          : "text-[#DC2626]"
        : badge
          ? "bg-gray-100 text-[#6B7280] border border-gray-200"
          : "text-[#6B7280]";

  return (
    <span
      className={clsx(
        "tnum inline-flex items-center gap-1 whitespace-nowrap font-semibold",
        badge ? "rounded-full px-2 py-0.5 text-[11px]" : "text-xs",
        colorClasses,
        className
      )}
      title={label ? `${label}: ${trend.formatted}` : trend.formatted}
    >
      {trend.indicator && <span aria-hidden className="text-[10px] leading-none">{trend.indicator}</span>}
      <span>{trend.formatted}</span>
      {label && (
        <span className={clsx("ml-0.5 font-sans text-[10px] font-medium opacity-80")}>
          {label}
        </span>
      )}
    </span>
  );
}

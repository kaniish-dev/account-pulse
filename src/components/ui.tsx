import type { ReactNode } from "react";
import type { Band } from "@/lib/types";
import clsx from "clsx";
import { HealthMetricTrend } from "./HealthMetricTrend";

export { HealthMetricTrend };

export const BAND_LABEL: Record<Band, string> = { green: "Healthy", amber: "Watch", red: "At risk" };
export const BAND_GLYPH: Record<Band, string> = { green: "○", amber: "◑", red: "●" };

export function HealthChip({ band, showLabel = true }: { band: Band; showLabel?: boolean }) {
  const cls = band === "red" ? "chip-red" : band === "amber" ? "chip-amber" : "chip-green";
  return (
    <span className={cls}>
      <span aria-hidden>{BAND_GLYPH[band]}</span>
      {showLabel && BAND_LABEL[band]}
    </span>
  );
}

export function AccentBar({ band }: { band: Band }) {
  return <div className={clsx("accent self-stretch", `accent-${band}`)} />;
}

export function Kicker({ children }: { children: ReactNode }) {
  return <div className="kicker">{children}</div>;
}

export function StatTile({
  label,
  value,
  sub,
  emphasis,
  trend,
  trendUnit = "%",
  trendLabel,
  onClick,
  active,
  hint,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  emphasis?: boolean;
  trend?: number | string | null;
  trendUnit?: string;
  trendLabel?: string;
  onClick?: () => void;
  active?: boolean;
  hint?: string;
}) {
  const baseClass = clsx(
    "card-interactive group relative overflow-hidden p-4 text-left transition-all duration-200 ease-spring sm:p-5 lg:p-6",
    emphasis && "border-ink bg-ink text-white shadow-tactile-sm hover:shadow-tactile",
    onClick && "w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2",
    active && emphasis && "ring-2 ring-ink ring-offset-2 shadow-tactile",
    active && !emphasis && "!border-[1.5px] !border-ink bg-white !shadow-tactile -translate-y-0.5"
  );

  const inner = (
    <>
      <div className="flex flex-wrap items-start justify-between gap-1.5 sm:gap-2">
        <div className={clsx("kicker leading-snug", emphasis && "text-white/60")}>{label}</div>
        {trend !== undefined && (
          <HealthMetricTrend value={trend} unit={trendUnit} badge label={trendLabel} />
        )}
      </div>
      <div className="mt-2 break-words text-xl font-bold tracking-tight tnum sm:mt-2.5 sm:text-2xl lg:text-3xl">{value}</div>
      {sub && (
        <div className={clsx("mt-1 font-mono text-[11px] leading-snug sm:mt-1.5 sm:text-xs", emphasis ? "text-white/70" : "text-ink-faint")}>
          {sub}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={Boolean(active)} className={baseClass}>
        {inner}
      </button>
    );
  }

  return <div className={baseClass}>{inner}</div>;
}

export function Bar({ value, max = 100, over }: { value: number; max?: number; over?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full border border-paper-line/80 bg-paper-muted">
      <div
        className={clsx(
          "h-full rounded-full transition-all duration-500 ease-spring",
          over ? "bg-ink" : "bg-ink-muted"
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Tiny monochrome sparkline. */
export function Sparkline({ points, width = 120, height = 32 }: { points: number[]; width?: number; height?: number }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${(i * step).toFixed(1)} ${(height - ((p - min) / span) * height).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={width} height={height} className="overflow-visible">
      <path d={d} fill="none" stroke="#0a0a0a" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={width} cy={height - ((points[points.length - 1] - min) / span) * height} r={2.4} fill="#0a0a0a" />
    </svg>
  );
}

export function SectionHeader({
  title,
  kicker,
  right,
  description,
}: {
  title: string;
  kicker?: string;
  right?: ReactNode;
  description?: string;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {kicker && <Kicker>{kicker}</Kicker>}
        <h2 className="mt-1 text-xl font-bold tracking-[-0.03em]">{title}</h2>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-faint">{description}</p>}
      </div>
      {right}
    </div>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted">
      {children}
    </span>
  );
}

import type { ReactNode } from "react";
import type { Band } from "@/lib/types";
import clsx from "clsx";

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
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  emphasis?: boolean;
}) {
  return (
    <div className={clsx("card card-pad", emphasis && "bg-ink text-white")}>
      <div className={clsx("kicker", emphasis && "text-white/60")}>{label}</div>
      <div className="mt-2 text-3xl font-semibold tracking-tight tnum">{value}</div>
      {sub && <div className={clsx("mt-1 text-sm", emphasis ? "text-white/70" : "text-ink-faint")}>{sub}</div>}
    </div>
  );
}

export function Bar({ value, max = 100, over }: { value: number; max?: number; over?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-paper-muted">
      <div
        className={clsx("h-full rounded-full", over ? "bg-ink" : "bg-ink-muted")}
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
      <path d={d} fill="none" stroke="#0a0a0a" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={width} cy={height - ((points[points.length - 1] - min) / span) * height} r={2} fill="#0a0a0a" />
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
        <h2 className="mt-1 text-lg font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-faint">{description}</p>}
      </div>
      {right}
    </div>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-paper-line bg-paper-soft px-2 py-0.5 text-[11px] font-medium text-ink-muted">
      {children}
    </span>
  );
}

"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  Check,
  ExternalLink,
  FileText,
  Info,
  Minus,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { ScopeTaskDetection } from "@/lib/scopeDetector";
import {
  EXECUTION_BUCKETS,
  resolveExecutionBucket,
  type ExecutionBucket,
  type ScopePlanItem,
  type ScopeRole,
  type ScopeSummary,
} from "@/lib/scopeMaster";
import { Bar } from "./ui";

export function DeliveryVarianceBadge({
  planned,
  completed,
}: {
  planned: number | null;
  completed: number | null;
}) {
  if (planned === null || planned <= 0) {
    return (
      <span className="rounded-md border border-paper-border bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
        No target
      </span>
    );
  }
  const done = completed ?? 0;
  if (done > planned) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#16A34A]/25 bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#16A34A]">
        <TrendingUp size={10} /> +{done - planned} over-delivered
      </span>
    );
  }
  if (done === planned) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#16A34A]/25 bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#16A34A]">
        <Check size={10} /> On target
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#D97706]/25 bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#B45309]">
      <TrendingDown size={10} /> {planned - done} left (under)
    </span>
  );
}

export function ScopeBucketsPanel({
  clientId,
  period,
  role,
  items,
  summary,
  canEditPlan,
  canExecute,
  onAddTaskToBucket,
  onUpdateItemQty,
  onReload,
}: {
  clientId: string;
  period: string;
  role: ScopeRole;
  items: ScopePlanItem[];
  summary: ScopeSummary;
  canEditPlan: boolean;
  canExecute: boolean;
  onAddTaskToBucket: (bucket: ExecutionBucket) => void;
  onUpdateItemQty: (item: ScopePlanItem, nextCompleted: number) => Promise<void>;
  onReload: (toastMsg?: string) => Promise<void>;
}) {
  const [detecting, setDetecting] = useState(false);
  const [applying, setApplying] = useState(false);
  const [detections, setDetections] = useState<ScopeTaskDetection[] | null>(null);
  const [scannedSources, setScannedSources] = useState<string[]>([]);
  const [detectError, setDetectError] = useState("");

  async function runDetection() {
    setDetecting(true);
    setDetectError("");
    try {
      const res = await fetch("/api/scope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "detect_from_sources",
          role,
          payload: { clientId, period },
        }),
      });
      const json = (await res.json()) as {
        detections?: ScopeTaskDetection[];
        scannedSources?: string[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Detection failed.");
      setDetections(json.detections ?? []);
      setScannedSources(json.scannedSources ?? []);
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : "Could not scan data sources.");
    } finally {
      setDetecting(false);
    }
  }

  async function applyDetections(list: ScopeTaskDetection[]) {
    const actionable = list.filter(
      (d) =>
        d.detectedCompleted !== null ||
        d.detectedStatus !== null ||
        d.detectedUrls.length > 0 ||
        d.matchedDocs.length > 0
    );
    if (actionable.length === 0) return;

    setApplying(true);
    setDetectError("");
    try {
      const res = await fetch("/api/scope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply_detections",
          role,
          payload: {
            updates: actionable.map((d) => ({
              itemId: d.itemId,
              ...(d.detectedCompleted !== null ? { completedQuantity: d.detectedCompleted } : {}),
              ...(d.detectedStatus ? { status: d.detectedStatus } : {}),
              ...(d.detectedUrls.length > 0 ? { liveUrls: d.detectedUrls } : {}),
              detectedSourceNote: d.matchedSource,
            })),
          },
        }),
      });
      const json = (await res.json()) as { updatedCount?: number; error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to apply detected updates.");
      const appliedIds = new Set(actionable.map((a) => a.itemId));
      setDetections((prev) => (prev ? prev.filter((x) => !appliedIds.has(x.itemId)) : null));
      await onReload(`Synced ${json.updatedCount ?? actionable.length} deliverable(s) from sources`);
    } catch (err) {
      setDetectError(err instanceof Error ? err.message : "Could not apply detections.");
    } finally {
      setApplying(false);
    }
  }

  const itemsByBucket = new Map<ExecutionBucket, ScopePlanItem[]>();
  for (const b of EXECUTION_BUCKETS) itemsByBucket.set(b.key, []);
  for (const item of items) {
    if (item.status === "Not Applicable") continue;
    const bucket = resolveExecutionBucket(item);
    itemsByBucket.get(bucket)?.push(item);
  }

  return (
    <div className="space-y-5">
      {/* Delivery Health Calculation Transparency + Detect Action */}
      <div className="rounded-2xl border border-[#E2E2E2] bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2">
              <Info size={14} className="text-ink" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink">
                How Monthly Scope &amp; Client Delivery Health are calculated
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
              Each scoped deliverable scores <span className="font-mono font-semibold text-ink">min(100%, completed ÷ planned)</span> and feeds the client&apos;s <strong className="text-ink">Delivery</strong> pillar (20% of Client Health) equally—so extra backlinks highlight as <strong className="text-ink">Over-delivered</strong> without hiding incomplete Content Strategy, PR, Reddit, or SCB tasks.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="rounded-lg border border-ink bg-ink px-2.5 py-1 font-bold text-white">
                Delivery Health: {summary.deliveryHealthPct !== null ? `${summary.deliveryHealthPct}%` : "N/A"}
              </span>
              <span className="rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 text-ink">
                On target: <strong>{summary.onTargetCount}</strong>
              </span>
              <span className="rounded-lg border border-[#16A34A]/25 bg-[#DCFCE7] px-2.5 py-1 font-semibold text-[#16A34A]">
                Over-delivered: {summary.overDeliveredCount}
                {summary.overDeliveredUnits > 0 ? ` (+${summary.overDeliveredUnits} extra)` : ""}
              </span>
              <span className="rounded-lg border border-[#D97706]/25 bg-[#FEF3C7] px-2.5 py-1 font-semibold text-[#B45309]">
                Under-delivered: {summary.underDeliveredCount}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={runDetection}
            disabled={detecting}
            className="btn-primary shrink-0 px-3.5 py-2 text-xs disabled:opacity-45"
          >
            <Sparkles size={14} />
            {detecting ? "Scanning Sheets & Drive…" : "Detect status from Sheets & Drive"}
          </button>
        </div>

        {detectError && (
          <div className="mt-4 rounded-xl border-[1.5px] border-ink bg-paper-soft px-3.5 py-2 text-xs font-medium text-ink">
            {detectError}
          </div>
        )}

        {detections !== null && (
          <div className="mt-4 rounded-xl border border-paper-border bg-paper-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <strong className="text-ink">
                  Source Scan ({detections.length} match{detections.length === 1 ? "" : "es"})
                </strong>
                {scannedSources.length > 0 && (
                  <span className="ml-2 font-mono text-[11px] text-ink-faint">
                    Scanned: {scannedSources.join(" · ")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {detections.length > 0 && canExecute && (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => applyDetections(detections)}
                    className="btn-primary px-3 py-1.5 text-[11px]"
                  >
                    {applying ? "Applying…" : "Apply all matches"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDetections(null)}
                  className="font-mono text-[11px] text-ink-faint hover:text-ink"
                >
                  Close
                </button>
              </div>
            </div>

            {detections.length === 0 ? (
              <p className="mt-2 text-xs text-ink-faint">
                No matching rows or Drive docs found for current tasks. Connect the client&apos;s Google Sheet / Drive folder or add custom source keywords on the task.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-paper-line rounded-xl border border-paper-border bg-white">
                {detections.map((d) => (
                  <li key={d.itemId} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink">{d.activityName}</span>
                        <span className="rounded bg-paper-soft px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                          {d.matchedSource}
                        </span>
                        {d.detectedCompleted !== null && (
                          <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#16A34A]">
                            Detected: {d.detectedCompleted}
                            {d.detectedPlanned !== null ? ` / ${d.detectedPlanned}` : ""}
                          </span>
                        )}
                        {d.detectedStatus && (
                          <span className="rounded border border-paper-border px-1.5 py-0.5 font-mono text-[10px] text-ink">
                            {d.detectedStatus}
                          </span>
                        )}
                      </div>
                      {d.snippet && (
                        <div className="mt-1 truncate font-mono text-[11px] text-ink-faint">
                          {d.snippet}
                        </div>
                      )}
                      {d.matchedDocs.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {d.matchedDocs.map((doc) => (
                            <a
                              key={doc.url}
                              href={doc.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[10px] font-medium text-ink hover:border-ink"
                            >
                              <FileText size={10} />
                              {doc.name}
                              <ExternalLink size={9} />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                    {canExecute && (
                      <button
                        type="button"
                        disabled={applying}
                        onClick={() => applyDetections([d])}
                        className="btn-ghost px-2.5 py-1 text-[11px]"
                      >
                        Apply
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Execution Buckets Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {EXECUTION_BUCKETS.map((bucket) => {
          const bSum = summary.byBucket[bucket.key];
          const bItems = itemsByBucket.get(bucket.key) ?? [];
          const pct = bSum.deliveryHealthPct;

          return (
            <div
              key={bucket.key}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E2E2] bg-white p-5 shadow-card"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-extrabold tracking-tight text-ink">
                        {bucket.label}
                      </h4>
                      <span className="rounded-md border border-paper-border bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                        {bItems.length} {bItems.length === 1 ? "task" : "tasks"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-faint">{bucket.description}</p>
                  </div>
                  {canEditPlan && (
                    <button
                      type="button"
                      onClick={() => onAddTaskToBucket(bucket.key)}
                      className="btn-ghost shrink-0 px-2.5 py-1 text-[11px]"
                    >
                      <Plus size={12} /> Add task
                    </button>
                  )}
                </div>

                <div className="mt-3.5 flex items-baseline justify-between">
                  <span className="tnum text-xl font-bold text-ink">
                    {pct !== null ? `${pct}%` : "—"}
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted tnum">
                    {bSum.completed} / {bSum.planned !== null ? bSum.planned : "N/A"} units
                  </span>
                </div>
                <div className="mt-1.5">
                  <Bar value={pct ?? 0} max={100} />
                </div>

                {bItems.length > 0 ? (
                  <ul className="mt-3.5 space-y-2">
                    {bItems.map((item) => {
                      const done = item.completedQuantity ?? 0;
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-paper-border bg-paper-soft/60 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-ink">
                              {item.activityName}
                              {item.custom && (
                                <span className="ml-1.5 rounded bg-white px-1 py-0.5 font-mono text-[9px] uppercase text-ink-faint">
                                  Custom
                                </span>
                              )}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {canExecute ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateItemQty(item, Math.max(0, done - 1))}
                                    className="flex h-5 w-5 items-center justify-center rounded border border-paper-border bg-white text-ink hover:border-ink"
                                    aria-label={`Decrease completed for ${item.activityName}`}
                                  >
                                    <Minus size={10} />
                                  </button>
                                  <span className="tnum min-w-[44px] text-center font-mono text-[11px] font-bold text-ink">
                                    {done}/{item.plannedQuantity ?? "—"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateItemQty(item, done + 1)}
                                    className="flex h-5 w-5 items-center justify-center rounded border border-paper-border bg-white text-ink hover:border-ink"
                                    aria-label={`Increase completed for ${item.activityName}`}
                                  >
                                    <Plus size={10} />
                                  </button>
                                </>
                              ) : (
                                <span className="tnum font-mono text-[11px] font-bold text-ink">
                                  {done}/{item.plannedQuantity ?? "—"}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                            <DeliveryVarianceBadge
                              planned={item.plannedQuantity}
                              completed={item.completedQuantity}
                            />
                            {item.detectedSourceNote && (
                              <span className="truncate font-mono text-[10px] text-ink-faint">
                                {item.detectedSourceNote}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="mt-3.5 rounded-xl border border-dashed border-paper-border bg-paper-soft/40 px-3 py-3 text-center text-[11px] text-ink-faint">
                    No tasks in {bucket.label} yet.
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

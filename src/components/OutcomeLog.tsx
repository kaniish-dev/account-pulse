"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";

interface Outcome {
  id: string;
  clientId: string;
  clientName: string;
  action: string;
  result: string;
  note: string;
  recordedAt: string;
}

const RESULT_LABEL: Record<string, string> = {
  accepted: "Accepted",
  declined: "Declined",
  saved: "Saved",
  lost: "Lost",
  pending: "Pending",
};

export function OutcomeLog({ initialOutcomes }: { initialOutcomes?: Outcome[] }) {
  const [outcomes, setOutcomes] = useState<Outcome[]>(initialOutcomes ?? []);
  const [loaded, setLoaded] = useState(Boolean(initialOutcomes));

  useEffect(() => {
    if (initialOutcomes) return;
    fetch("/api/outcomes")
      .then((r) => r.json())
      .then((d) => setOutcomes(d.outcomes ?? []))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [initialOutcomes]);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <History size={16} className="text-ink" />
          <h3 className="text-base font-bold tracking-[-0.02em]">Outcome log</h3>
        </div>
        <span className="rounded-md border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[11px] font-medium text-ink-muted tnum">
          {outcomes.length} recorded
        </span>
      </div>
      <div className="hairline" />
      {!loaded ? (
        <div className="px-5 py-8 text-center font-mono text-xs text-ink-faint">Loading…</div>
      ) : outcomes.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-ink-faint">
          No outcomes recorded yet. Open a client and record what happened to its recommendation.
        </div>
      ) : (
        <ul className="divide-y divide-paper-line">
          {outcomes.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-paper-soft">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{o.clientName}</div>
                <div className="truncate text-xs text-ink-faint">{o.action}{o.note ? ` — ${o.note}` : ""}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="chip-green">{RESULT_LABEL[o.result] ?? o.result}</div>
                <div className="mt-1 font-mono text-[11px] text-ink-faint tnum">{new Date(o.recordedAt).toLocaleDateString()}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

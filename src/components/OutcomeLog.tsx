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

export function OutcomeLog() {
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/outcomes")
      .then((r) => r.json())
      .then((d) => setOutcomes(d.outcomes ?? []))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="card">
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <History size={16} className="text-ink-faint" />
          <h3 className="text-sm font-semibold">Outcome log</h3>
        </div>
        <span className="text-xs text-ink-faint">{outcomes.length} recorded</span>
      </div>
      <div className="hairline" />
      {!loaded ? (
        <div className="px-5 py-8 text-center text-sm text-ink-faint">Loading…</div>
      ) : outcomes.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-ink-faint">
          No outcomes recorded yet. Open a client and record what happened to its recommendation.
        </div>
      ) : (
        <ul className="divide-y divide-paper-line">
          {outcomes.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{o.clientName}</div>
                <div className="truncate text-xs text-ink-faint">{o.action}{o.note ? ` — ${o.note}` : ""}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-xs font-semibold">{RESULT_LABEL[o.result] ?? o.result}</div>
                <div className="text-[11px] text-ink-faint">{new Date(o.recordedAt).toLocaleDateString()}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

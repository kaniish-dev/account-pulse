"use client";

import { useState } from "react";
import { Globe, Plus, X } from "lucide-react";
import { mergeUniqueDomains, normalizeDomain, parseCompetitorDomains } from "@/lib/domains";

export function CompetitorDomainsInput({
  competitors,
  onChange,
  clientDomain,
}: {
  competitors: string[];
  onChange: (next: string[]) => void;
  clientDomain?: string;
}) {
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");

  function addFromInput(rawValue = draft) {
    const trimmed = rawValue.trim();
    if (!trimmed) return;

    const parsed = parseCompetitorDomains(trimmed);
    if (parsed.length === 0) {
      setHint("Enter a valid domain like competitor.com (or comma-separated domains).");
      return;
    }

    const own = clientDomain ? normalizeDomain(clientDomain) : "";
    const filtered = own ? parsed.filter((d) => d !== own) : parsed;
    if (own && parsed.some((d) => d === own) && filtered.length === 0) {
      setHint(`${own} is already set as the client's primary domain.`);
      return;
    }

    const merged = mergeUniqueDomains(competitors, filtered);
    if (merged.length === competitors.length) {
      setHint("That competitor domain is already in the list.");
      setDraft("");
      return;
    }

    onChange(merged);
    setDraft("");
    setHint(
      own && parsed.some((d) => d === own)
        ? `Added new competitors (skipped ${own}, which is the client's own domain).`
        : ""
    );
  }

  function removeDomain(target: string) {
    onChange(competitors.filter((d) => d !== target));
    setHint("");
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addFromInput();
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
          Competitor domains ({competitors.length})
        </span>
        {competitors.length > 1 && (
          <button
            type="button"
            onClick={() => {
              onChange([]);
              setHint("");
            }}
            className="font-mono text-[11px] font-medium text-ink-faint transition-colors hover:text-ink"
          >
            Clear all
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Globe
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
          />
          <input
            type="text"
            className="inp pl-9 font-mono text-xs"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (hint) setHint("");
            }}
            onKeyDown={handleKeyDown}
            placeholder="e.g. ahrefs.com or paste comma-separated domains"
          />
        </div>
        <button
          type="button"
          onClick={() => addFromInput()}
          className="btn-primary shrink-0 justify-center px-3.5 py-2 text-xs"
        >
          <Plus size={14} /> Add competitor
        </button>
      </div>

      <p className="mt-1.5 text-[11px] text-ink-faint">
        Add as many competitor domains as you want. Press <span className="font-mono">Enter</span>, comma, or paste multiple domains at once.
      </p>

      {hint && (
        <div className="mt-2 rounded-lg border border-ink/20 bg-paper-soft px-3 py-1.5 font-mono text-[11px] text-ink">
          {hint}
        </div>
      )}

      {competitors.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {competitors.map((domain, idx) => (
            <li
              key={domain}
              className="animate-pop-in inline-flex items-center gap-2 rounded-xl border border-paper-border bg-paper-soft px-2.5 py-1.5 font-mono text-xs text-ink transition-colors hover:border-ink"
            >
              <span className="text-[10px] font-semibold text-ink-faint tnum">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span className="font-semibold">{domain}</span>
              <button
                type="button"
                onClick={() => removeDomain(domain)}
                className="rounded-md p-0.5 text-ink-faint transition-colors hover:bg-white hover:text-ink"
                aria-label={`Remove competitor ${domain}`}
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-3 rounded-xl border border-dashed border-paper-border bg-paper-soft/60 px-4 py-3 text-xs text-ink-faint">
          No competitors added yet.
        </div>
      )}
    </div>
  );
}

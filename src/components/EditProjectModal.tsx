"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { ArrowRight, Globe, X } from "lucide-react";
import type { AccountManager, Client, Currency } from "@/lib/types";
import { normalizeDomain } from "@/lib/domains";
import { CompetitorDomainsInput } from "./CompetitorDomainsInput";
import { MonochromeSelect, NumericStepperField } from "./Tactile";

export function EditProjectModal({
  client,
  managers,
  canViewRetainer = true,
  onClose,
  onSaved,
}: {
  client: Client;
  managers: AccountManager[];
  canViewRetainer?: boolean;
  onClose: () => void;
  onSaved: (updated: Client) => void;
}) {
  const [name, setName] = useState(client.name);
  const [domain, setDomain] = useState(client.domain ?? "");
  const [competitors, setCompetitors] = useState<string[]>(client.competitors ?? []);
  const [industry, setIndustry] = useState(client.industry === "—" ? "" : client.industry);
  const [accountManager, setAccountManager] = useState(client.accountManager);
  const [currency, setCurrency] = useState<Currency>(client.currency ?? "INR");
  const [retainer, setRetainer] = useState(client.retainer);
  const [scope, setScope] = useState(client.scope);
  const [ga4, setGa4] = useState(client.dataSources?.ga4 ?? "");
  const [gsc, setGsc] = useState(client.dataSources?.gsc ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const managerOptions = useMemo(() => {
    const opts = managers.map((m) => ({
      value: m.name,
      label: m.name,
      meta: "Account Manager",
    }));
    if (accountManager && !opts.some((o) => o.value === accountManager)) {
      opts.unshift({ value: accountManager, label: accountManager, meta: "Current" });
    }
    return opts;
  }, [managers, accountManager]);

  const currencySymbol = currency === "USD" ? "$" : "₹";

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Client name is required.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const normalizedDomain = normalizeDomain(domain) || domain.trim().toLowerCase();
      const res = await fetch(`/api/clients/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          domain: normalizedDomain,
          competitors,
          industry: industry.trim() || "—",
          accountManager,
          currency,
          retainer,
          monthlyTarget: client.monthlyTarget,
          scope,
          dataSources: {
            ga4: ga4.trim() || null,
            gsc: gsc.trim() || null,
            sheet: client.dataSources?.sheet ?? null,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save project details.");
      onSaved(data.client as Client);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Edit ${client.name} project details`}
        className="animate-pop-in flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-[1.5px] border-ink bg-white shadow-tactile"
      >
        <div className="flex items-center justify-between border-b border-paper-line px-6 py-4">
          <div>
            <div className="kicker">Project Details</div>
            <h2 className="mt-0.5 text-lg font-extrabold tracking-[-0.03em] text-ink">
              Edit {client.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-paper-border p-1.5 text-ink-muted transition-colors hover:border-ink hover:text-ink"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {error && (
              <div className="rounded-xl border-[1.5px] border-ink bg-paper-soft px-4 py-2.5 text-xs font-medium text-ink">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  Client name *
                </span>
                <input
                  className="inp"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Harbour Dental"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  Primary domain
                </span>
                <div className="relative">
                  <Globe
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
                  />
                  <input
                    className="inp pl-9 font-mono text-xs"
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="e.g. harbourdental.com"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  Industry
                </span>
                <input
                  className="inp"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g. Healthcare"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  Account manager
                </span>
                <MonochromeSelect
                  value={accountManager}
                  onChange={setAccountManager}
                  options={managerOptions}
                  placeholder="Choose an account manager"
                />
              </label>

              <div className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  Billing currency
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(["INR", "USD"] as Currency[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCurrency(c)}
                      className={clsx(
                        "rounded-xl border px-3 py-2.5 font-mono text-xs font-semibold transition-all duration-200",
                        currency === c
                          ? "border-ink bg-ink text-white shadow-tactile-xs"
                          : "border-paper-border bg-paper-soft text-ink-muted hover:border-ink hover:text-ink"
                      )}
                    >
                      {c === "INR" ? "INR (₹)" : "USD ($)"}
                    </button>
                  ))}
                </div>
              </div>

              {canViewRetainer ? (
                <label className="block">
                  <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    Monthly retainer ({currencySymbol})
                  </span>
                  <NumericStepperField
                    value={retainer}
                    onChange={setRetainer}
                    step={currency === "USD" ? 500 : 10000}
                    min={0}
                    prefix={currencySymbol}
                    suffix="/mo"
                  />
                </label>
              ) : (
                <div className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5 text-xs text-ink-muted">
                  Monthly retainer is restricted to Founder, BGO, AM, Client Manager &amp; Execution Team Manager.
                </div>
              )}
            </div>

            <div className="rounded-xl border border-paper-border bg-paper-soft/50 p-4">
              <CompetitorDomainsInput
                competitors={competitors}
                onChange={setCompetitors}
                clientDomain={domain}
              />
            </div>

            <label className="block">
              <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Scope summary
              </span>
              <textarea
                className="inp"
                rows={2}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                placeholder="One crisp line on what the retainer covers."
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  GA4 Property ID
                </span>
                <input
                  className="inp font-mono text-xs"
                  value={ga4}
                  onChange={(e) => setGa4(e.target.value)}
                  placeholder="e.g. 345678901"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  GSC Site URL
                </span>
                <input
                  className="inp font-mono text-xs"
                  value={gsc}
                  onChange={(e) => setGsc(e.target.value)}
                  placeholder="e.g. https://client.com/"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper-line bg-paper-soft px-6 py-3.5">
            <Link
              href={`/onboarding?edit=${client.id}`}
              className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-ink-muted underline decoration-ink/30 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              Edit scope, add-ons &amp; KPI sheet
              <ArrowRight size={12} />
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
              >
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

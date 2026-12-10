"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Trash2,
  UploadCloud,
  Link2,
  FileSpreadsheet,
  Building2,
  ListChecks,
  Sparkles,
  Database,
  CheckCircle2,
} from "lucide-react";
import type { AccountManager, Client, Evidence, MonthPoint, ServiceKey } from "@/lib/types";
import { SERVICES, SERVICE_ORDER } from "@/lib/services";
import { PITCH_HOURS, DEFAULT_PRICE } from "@/lib/serviceDefaults";
import { parseWorkbook, buildHistory, type ParsedSheet } from "@/lib/sheet";

interface SvcRow {
  key: ServiceKey;
  contracted: number;
  delivered: number;
  pricePerUnit: number;
  expected: number;
  evidence: Evidence;
}

const STEPS = [
  { label: "Client", icon: Building2 },
  { label: "Monthly scope", icon: ListChecks },
  { label: "Add-ons", icon: Sparkles },
  { label: "Data sources", icon: Database },
  { label: "Review", icon: Check },
];

function newRow(key: ServiceKey): SvcRow {
  return { key, contracted: 1, delivered: 1, pricePerUnit: DEFAULT_PRICE[key], expected: 1, evidence: "none" };
}

export function Onboarding({ managers }: { managers: AccountManager[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Step 1
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [accountManager, setAccountManager] = useState(managers[0]?.name ?? "");
  const [retainer, setRetainer] = useState(5000);
  const [plannedHours, setPlannedHours] = useState(40);
  const [hoursUsed, setHoursUsed] = useState(0);
  const [monthlyTarget, setMonthlyTarget] = useState(20000);
  const [scope, setScope] = useState("");
  const [relationship, setRelationship] = useState<number | null>(70);
  const [communication, setCommunication] = useState<number | null>(70);
  const [commercial, setCommercial] = useState<number | null>(70);

  // Steps 2 + 3
  const [scopeRows, setScopeRows] = useState<SvcRow[]>([{ ...newRow("content"), contracted: 6, delivered: 6, expected: 6 }]);
  const [addonRows, setAddonRows] = useState<SvcRow[]>([]);

  // Step 4
  const [history, setHistory] = useState<MonthPoint[]>([]);
  const [sheetName, setSheetName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedSheet | null>(null);
  const [monthCol, setMonthCol] = useState<string>("");
  const [metricCol, setMetricCol] = useState<string>("");
  const [ga4, setGa4] = useState("");
  const [gsc, setGsc] = useState("");
  const [ga4On, setGa4On] = useState(false);
  const [gscOn, setGscOn] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const previewHistory = parsed && monthCol && metricCol ? buildHistory(parsed.rows, monthCol, metricCol) : [];

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const buf = await file.arrayBuffer();
      const p = parseWorkbook(buf);
      setParsed(p);
      setSheetName(file.name);
      setMonthCol(p.suggestedMonth ?? p.columns[0] ?? "");
      setMetricCol(p.suggestedMetric ?? "");
    } catch {
      setError("Could not read that file. Use a .csv or .xlsx with a month column and a metric column.");
    }
  }

  function applySheet() {
    setHistory(previewHistory);
  }

  function toClient(): Partial<Client> {
    const rows = [
      ...scopeRows.map((r) => ({ ...r, isAddOn: false })),
      ...addonRows.map((r) => ({ ...r, isAddOn: true })),
    ];
    return {
      name,
      industry,
      accountManager,
      retainer,
      plannedHours,
      hoursUsed,
      monthlyTarget,
      scope,
      manager: { relationship, communication, commercial },
      services: rows.map((r) => ({
        key: r.key,
        contracted: Number(r.contracted),
        delivered: Number(r.delivered),
        expected: Math.max(Number(r.expected), Number(r.contracted)),
        pricePerUnit: Number(r.pricePerUnit),
        pitchHours: PITCH_HOURS[r.key],
        evidence: r.evidence,
        asks: 0,
        isAddOn: r.isAddOn,
      })),
      history,
      requests: [],
      dataSources: { ga4: ga4On ? ga4 : null, gsc: gscOn ? gsc : null, sheet: sheetName },
    };
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toClient()),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not create the client.");
      router.push(`/clients/${data.client.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  function next() {
    if (step === 0 && !name.trim()) { setError("Client name is required."); return; }
    setError("");
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }
  function back() { setError(""); setStep((s) => Math.max(0, s - 1)); }

  return (
    <div className="animate-fade-in">
      {/* Stepper */}
      <div className="mb-7 flex flex-wrap items-center gap-2">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const state = i === step ? "active" : i < step ? "done" : "todo";
          return (
            <div key={s.label} className="flex items-center gap-2">
              <button
                onClick={() => i < step && setStep(i)}
                className={clsx(
                  "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  state === "active" && "bg-ink text-white",
                  state === "done" && "bg-paper-muted text-ink",
                  state === "todo" && "text-ink-faint"
                )}
              >
                {state === "done" ? <Check size={14} /> : <Icon size={14} />}
                {s.label}
              </button>
              {i < STEPS.length - 1 && <div className="h-px w-5 bg-paper-line" />}
            </div>
          );
        })}
      </div>

      {error && <div className="mb-4 rounded-lg border border-ink/20 bg-paper-muted px-4 py-2.5 text-sm">{error}</div>}

      {/* Step content */}
      {step === 0 && (
        <div className="space-y-5">
          <div className="card card-pad">
            <h3 className="text-sm font-semibold">Client details</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Client name *"><input className="inp" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Harbour Dental" /></Field>
              <Field label="Industry"><input className="inp" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="e.g. Healthcare" /></Field>
              <Field label="Account manager">
                <select className="inp" value={accountManager} onChange={(e) => setAccountManager(e.target.value)}>
                  {managers.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
                </select>
              </Field>
              <Field label="Monthly retainer ($)"><input type="number" className="inp" value={retainer} onChange={(e) => setRetainer(Number(e.target.value))} /></Field>
              <Field label="Planned hours / month"><input type="number" className="inp" value={plannedHours} onChange={(e) => setPlannedHours(Number(e.target.value))} /></Field>
              <Field label="Hours used this month"><input type="number" className="inp" value={hoursUsed} onChange={(e) => setHoursUsed(Number(e.target.value))} /></Field>
              <Field label="Monthly organic-clicks target"><input type="number" className="inp" value={monthlyTarget} onChange={(e) => setMonthlyTarget(Number(e.target.value))} /></Field>
            </div>
            <div className="mt-4">
              <Field label="Scope summary"><textarea className="inp" rows={2} value={scope} onChange={(e) => setScope(e.target.value)} placeholder="One line on what the retainer covers." /></Field>
            </div>
          </div>
          <div className="card card-pad">
            <h3 className="text-sm font-semibold">Relationship read <span className="font-normal text-ink-faint">— the account manager&apos;s starting view (optional)</span></h3>
            <div className="mt-4 grid gap-5 sm:grid-cols-3">
              <Slider label="Relationship" value={relationship} onChange={setRelationship} />
              <Slider label="Communication" value={communication} onChange={setCommunication} />
              <Slider label="Commercial" value={commercial} onChange={setCommercial} />
            </div>
          </div>
        </div>
      )}

      {step === 1 && (
        <ServiceTable
          title="Monthly scope"
          description="The services this client buys as part of the retainer. Contracted vs delivered feeds the delivery gap and health."
          rows={scopeRows}
          setRows={setScopeRows}
          allowExpected
        />
      )}

      {step === 2 && (
        <ServiceTable
          title="Running add-ons"
          description="Extra services currently running outside the core retainer. Add any paid add-ons already in flight."
          rows={addonRows}
          setRows={setAddonRows}
          allowExpected
          addon
        />
      )}

      {step === 3 && (
        <div className="space-y-5">
          <div className="card card-pad">
            <div className="flex items-center gap-2"><FileSpreadsheet size={16} /><h3 className="text-sm font-semibold">Upload KPI sheet</h3></div>
            <p className="mt-1 text-xs text-ink-faint">Upload the centralized sheet (.csv or .xlsx) with weekly or monthly clicks. Weekly rows are summed into months automatically.</p>
            <div className="mt-4">
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" onChange={onFile} className="hidden" />
              <button onClick={() => fileRef.current?.click()} className="btn-ghost w-full border-dashed py-6">
                <UploadCloud size={18} /> {sheetName ? `Replace — ${sheetName}` : "Choose a .csv or .xlsx file"}
              </button>
            </div>
            {parsed && (
              <div className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Month column">
                    <select className="inp" value={monthCol} onChange={(e) => setMonthCol(e.target.value)}>
                      {parsed.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </Field>
                  <Field label="Metric column (clicks / sessions)">
                    <select className="inp" value={metricCol} onChange={(e) => setMetricCol(e.target.value)}>
                      <option value="">Select…</option>
                      {parsed.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </Field>
                </div>
                {previewHistory.length > 0 && (
                  <div className="rounded-lg bg-paper-soft p-3 text-xs">
                    <div className="mb-1 font-medium">{previewHistory.length} months detected · {previewHistory[0].month} → {previewHistory[previewHistory.length - 1].month}</div>
                    <div className="flex flex-wrap gap-1.5 text-ink-faint">
                      {previewHistory.slice(-6).map((p) => <span key={p.month} className="tnum rounded bg-white px-1.5 py-0.5 border border-paper-line">{p.month}: {p.clicks.toLocaleString()}</span>)}
                    </div>
                    <button onClick={applySheet} className="btn-primary mt-3 px-3 py-1.5 text-xs">
                      {history.length ? <><Check size={14} /> Applied</> : "Use this data"}
                    </button>
                  </div>
                )}
              </div>
            )}
            {history.length > 0 && !parsed && (
              <div className="mt-3 text-xs text-ink-faint">{history.length} months loaded.</div>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Connector
              name="Google Analytics 4"
              hint="GA4 property ID, e.g. 345678901"
              value={ga4} setValue={setGa4} on={ga4On} setOn={setGa4On}
            />
            <Connector
              name="Google Search Console"
              hint="Site URL, e.g. https://client.com/"
              value={gsc} setValue={setGsc} on={gscOn} setOn={setGscOn}
            />
          </div>
          <p className="text-xs text-ink-faint">
            Live GA4 / GSC sync needs a Google OAuth client (or a service account) — once added, Connect runs the real
            authorization and pulls data on a schedule. For now, connecting records the property so the client is ready.
          </p>
        </div>
      )}

      {step === 4 && (
        <div className="card card-pad">
          <h3 className="text-sm font-semibold">Review &amp; create</h3>
          <dl className="mt-4 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            <Row k="Client" v={name || "—"} />
            <Row k="Industry" v={industry || "—"} />
            <Row k="Account manager" v={accountManager} />
            <Row k="Retainer" v={`$${retainer.toLocaleString()}/mo`} />
            <Row k="Planned hours" v={`${plannedHours}/mo`} />
            <Row k="Monthly target" v={`${monthlyTarget.toLocaleString()} clicks`} />
            <Row k="Scope services" v={`${scopeRows.length}`} />
            <Row k="Add-ons" v={`${addonRows.length}`} />
            <Row k="KPI history" v={history.length ? `${history.length} months` : "none yet"} />
            <Row k="GA4" v={ga4On ? ga4 : "not connected"} />
            <Row k="GSC" v={gscOn ? gsc : "not connected"} />
          </dl>
          {history.length > 0 && history.length < 13 && (
            <div className="mt-4 rounded-lg bg-paper-muted px-3 py-2 text-xs">
              Less than a year of history — health and action will work, but the forecast will say it needs more data.
            </div>
          )}
          <button onClick={submit} disabled={busy} className="btn-primary mt-5 disabled:opacity-50">
            {busy ? "Creating…" : "Create client"} <ArrowRight size={16} />
          </button>
        </div>
      )}

      {/* Nav */}
      <div className="mt-6 flex items-center justify-between">
        <button onClick={back} disabled={step === 0} className="btn-ghost disabled:opacity-40"><ArrowLeft size={16} /> Back</button>
        {step < STEPS.length - 1 && <button onClick={next} className="btn-primary">Continue <ArrowRight size={16} /></button>}
      </div>
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      {children}
    </label>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between border-b border-paper-line py-1.5"><dt className="text-ink-faint">{k}</dt><dd className="font-medium">{v}</dd></div>;
}

function Slider({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex items-center gap-2">
          <span className="tnum text-sm text-ink-faint">{value ?? "—"}</span>
          <button onClick={() => onChange(value === null ? 70 : null)} className="text-[11px] text-ink-faint underline hover:text-ink">{value === null ? "set" : "skip"}</button>
        </div>
      </div>
      <input type="range" min={0} max={100} value={value ?? 0} disabled={value === null} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-ink disabled:opacity-30" />
    </div>
  );
}

function ServiceTable({
  title, description, rows, setRows, allowExpected, addon,
}: {
  title: string;
  description: string;
  rows: SvcRow[];
  setRows: (r: SvcRow[]) => void;
  allowExpected?: boolean;
  addon?: boolean;
}) {
  const used = new Set(rows.map((r) => r.key));
  const available = SERVICE_ORDER.filter((k) => !used.has(k));

  function update(i: number, patch: Partial<SvcRow>) {
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  return (
    <div className="card card-pad">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-2xl text-xs text-ink-faint">{description}</p>

      <div className="mt-4 space-y-3">
        {rows.length === 0 && <div className="rounded-lg border border-dashed border-paper-line py-6 text-center text-sm text-ink-faint">No {addon ? "add-ons" : "services"} yet. Add one below.</div>}
        {rows.map((r, i) => (
          <div key={r.key} className="rounded-xl border border-paper-line p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{SERVICES[r.key].label}</span>
              <button onClick={() => setRows(rows.filter((_, idx) => idx !== i))} className="text-ink-faint hover:text-ink"><Trash2 size={15} /></button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Contracted / mo"><input type="number" className="inp" value={r.contracted} onChange={(e) => update(i, { contracted: Number(e.target.value) })} /></Field>
              <Field label="Delivered / mo"><input type="number" className="inp" value={r.delivered} onChange={(e) => update(i, { delivered: Number(e.target.value) })} /></Field>
              <Field label="Price / unit ($)"><input type="number" className="inp" value={r.pricePerUnit} onChange={(e) => update(i, { pricePerUnit: Number(e.target.value) })} /></Field>
              {allowExpected && (
                <Field label="Recommended level"><input type="number" className="inp" value={r.expected} onChange={(e) => update(i, { expected: Number(e.target.value) })} /></Field>
              )}
            </div>
            {allowExpected && r.expected > r.contracted && (
              <div className="mt-2">
                <Field label="Evidence for the gap">
                  <select className="inp" value={r.evidence} onChange={(e) => update(i, { evidence: e.target.value as Evidence })}>
                    <option value="none">None</option>
                    <option value="weak">Weak</option>
                    <option value="moderate">Moderate</option>
                    <option value="strong">Strong</option>
                  </select>
                </Field>
              </div>
            )}
          </div>
        ))}
      </div>

      {available.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {available.map((k) => (
            <button key={k} onClick={() => setRows([...rows, newRow(k)])} className="btn-ghost px-2.5 py-1 text-xs">
              <Plus size={13} /> {SERVICES[k].short}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Connector({
  name, hint, value, setValue, on, setOn,
}: {
  name: string;
  hint: string;
  value: string;
  setValue: (v: string) => void;
  on: boolean;
  setOn: (b: boolean) => void;
}) {
  return (
    <div className="card card-pad">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2"><Link2 size={16} /><h3 className="text-sm font-semibold">{name}</h3></div>
        {on ? <span className="chip-green"><CheckCircle2 size={12} /> Connected</span> : <span className="chip-amber">Not connected</span>}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="inp flex-1" value={value} onChange={(e) => setValue(e.target.value)} placeholder={hint} />
        {on ? (
          <button onClick={() => setOn(false)} className="btn-ghost px-3 py-2 text-xs">Disconnect</button>
        ) : (
          <button onClick={() => value.trim() && setOn(true)} className="btn-primary px-3 py-2 text-xs">Connect</button>
        )}
      </div>
    </div>
  );
}

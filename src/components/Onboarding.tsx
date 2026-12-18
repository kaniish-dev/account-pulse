"use client";

import { useMemo, useRef, useState } from "react";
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
  Globe,
  Pencil,
} from "lucide-react";
import type { AccountManager, Client, Currency, Evidence, MonthPoint, ServiceKey } from "@/lib/types";
import { SERVICES, SERVICE_ORDER } from "@/lib/services";
import { PITCH_HOURS, DEFAULT_PRICE } from "@/lib/serviceDefaults";
import { parseWorkbook, buildHistory, type ParsedSheet } from "@/lib/sheet";
import { normalizeDomain } from "@/lib/domains";
import { ClientDrivePanel } from "./ClientDrivePanel";
import { CompetitorDomainsInput } from "./CompetitorDomainsInput";
import {
  AnimatedCheckmark,
  Magnetic,
  MonochromeSelect,
  NumericStepperField,
  useSlidingIndicator,
} from "./Tactile";

interface SvcRow {
  key: ServiceKey;
  contracted: number;
  delivered: number;
  pricePerUnit: number;
  expected: number;
  evidence: Evidence;
}

const STEPS = [
  { label: "Client", cta: "Monthly scope", icon: Building2 },
  { label: "Monthly scope", cta: "Add-ons", icon: ListChecks },
  { label: "Add-ons", cta: "Data sources", icon: Sparkles },
  { label: "Data sources", cta: "Review", icon: Database },
  { label: "Review", cta: "Create client", icon: Check },
];

const INDUSTRY_SUGGESTIONS = [
  "Healthcare",
  "SaaS",
  "E-commerce",
  "Real Estate",
  "Fintech",
  "Hospitality",
];

function newRow(key: ServiceKey): SvcRow {
  return { key, contracted: 1, delivered: 1, pricePerUnit: DEFAULT_PRICE[key], expected: 1, evidence: "none" };
}

function toSvcRow(s: Client["services"][number]): SvcRow {
  return {
    key: s.key,
    contracted: s.contracted,
    delivered: s.delivered,
    pricePerUnit: s.pricePerUnit,
    expected: s.expected,
    evidence: s.evidence,
  };
}

export function Onboarding({
  managers,
  initialClient,
  existingClients = [],
  canViewRetainer = true,
  activeRole = "Founder",
}: {
  managers: AccountManager[];
  initialClient?: Client;
  existingClients?: { id: string; name: string; domain?: string }[];
  canViewRetainer?: boolean;
  activeRole?: string;
}) {
  const router = useRouter();
  const isEdit = Boolean(initialClient);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [chipPop, setChipPop] = useState<string | null>(null);

  // Step 1
  const [name, setName] = useState(initialClient?.name ?? "");
  const [domain, setDomain] = useState(initialClient?.domain ?? "");
  const [competitors, setCompetitors] = useState<string[]>(initialClient?.competitors ?? []);
  const [industry, setIndustry] = useState(
    initialClient?.industry && initialClient.industry !== "—" ? initialClient.industry : ""
  );
  const [accountManager, setAccountManager] = useState(
    initialClient?.accountManager ?? managers[0]?.name ?? ""
  );
  const [currency, setCurrency] = useState<Currency>(initialClient?.currency ?? "INR");
  const [retainer, setRetainer] = useState(initialClient?.retainer ?? 250000);
  const monthlyTarget = initialClient?.monthlyTarget ?? 0;
  const [scope, setScope] = useState(initialClient?.scope ?? "");
  const relationship = 70;
  const communication = 70;
  const commercial = 70;

  // Steps 2 + 3
  const [scopeRows, setScopeRows] = useState<SvcRow[]>(() =>
    initialClient
      ? initialClient.services.filter((s) => !s.isAddOn).map(toSvcRow)
      : [{ ...newRow("content"), contracted: 6, delivered: 6, expected: 6 }]
  );
  const [addonRows, setAddonRows] = useState<SvcRow[]>(() =>
    initialClient ? initialClient.services.filter((s) => s.isAddOn).map(toSvcRow) : []
  );

  // Step 4
  const [history, setHistory] = useState<MonthPoint[]>(initialClient?.history ?? []);
  const [sheetName, setSheetName] = useState<string | null>(initialClient?.dataSources?.sheet ?? null);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(
    initialClient?.dataSources?.driveFolderId ?? null
  );
  const [driveFolderUrl, setDriveFolderUrl] = useState<string | null>(
    initialClient?.dataSources?.driveFolderUrl ?? null
  );
  const [sheetId, setSheetId] = useState<string | null>(
    initialClient?.dataSources?.sheetId ?? null
  );
  const [sheetUrl, setSheetUrl] = useState<string | null>(
    initialClient?.dataSources?.sheetUrl ?? null
  );
  const [parsed, setParsed] = useState<ParsedSheet | null>(null);
  const [monthCol, setMonthCol] = useState<string>("");
  const [metricCol, setMetricCol] = useState<string>("");
  const [ga4, setGa4] = useState(initialClient?.dataSources?.ga4 ?? "");
  const [gsc, setGsc] = useState(initialClient?.dataSources?.gsc ?? "");
  const [ga4On, setGa4On] = useState(Boolean(initialClient?.dataSources?.ga4));
  const [gscOn, setGscOn] = useState(Boolean(initialClient?.dataSources?.gsc));
  const fileRef = useRef<HTMLInputElement>(null);

  const currencySymbol = currency === "USD" ? "$" : "₹";
  const moneyLocale = currency === "USD" ? "en-US" : "en-IN";

  const previewHistory = parsed && monthCol && metricCol ? buildHistory(parsed.rows, monthCol, metricCol) : [];

  const managerOptions = useMemo(
    () =>
      managers.map((m) => ({
        value: m.name,
        label: m.name,
        meta: "Account Manager",
      })),
    [managers]
  );

  // Shared sliding pill for the 5-step onboarding track
  const { containerRef: stepperRef, setItemRef: setStepRef, rect: stepRect } = useSlidingIndicator<HTMLDivElement>(step);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const buf = await file.arrayBuffer();
      const p = await parseWorkbook(buf);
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
    const prevByKey = new Map(
      (initialClient?.services ?? []).map((s) => [`${s.key}:${Boolean(s.isAddOn)}`, s])
    );
    const normalizedDomain = normalizeDomain(domain) || domain.trim().toLowerCase();

    return {
      name,
      domain: normalizedDomain || undefined,
      competitors,
      industry,
      accountManager,
      currency,
      retainer,
      plannedHours: initialClient?.plannedHours ?? 0,
      hoursUsed: initialClient?.hoursUsed ?? 0,
      monthlyTarget,
      scope,
      manager: initialClient?.manager ?? { relationship, communication, commercial },
      services: rows.map((r) => {
        const prev = prevByKey.get(`${r.key}:${Boolean(r.isAddOn)}`);
        return {
          key: r.key,
          contracted: Number(r.contracted),
          delivered: Number(r.delivered),
          expected: Math.max(Number(r.expected), Number(r.contracted)),
          pricePerUnit: Number(r.pricePerUnit),
          pitchHours: prev?.pitchHours ?? PITCH_HOURS[r.key],
          evidence: r.evidence,
          asks: prev?.asks ?? 0,
          evidenceNote: prev?.evidenceNote,
          isAddOn: r.isAddOn,
        };
      }),
      history,
      requests: initialClient?.requests ?? [],
      dataSources: {
        ga4: ga4On ? ga4 : null,
        gsc: gscOn ? gsc : null,
        sheet: sheetName,
        driveFolderId,
        driveFolderUrl,
        sheetId,
        sheetUrl,
      },
    };
  }

  async function submit() {
    if (!name.trim()) {
      setStep(0);
      setError("Client name is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const endpoint = isEdit && initialClient ? `/api/clients/${initialClient.id}` : "/api/clients";
      const res = await fetch(endpoint, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toClient()),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save the client.");
      router.push(`/clients/${data.client.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  function goToStep(target: number) {
    if (target > 0 && !name.trim()) {
      setError("Client name is required before moving ahead.");
      return;
    }
    setError("");
    setStep(target);
  }

  function next() {
    if (step === 0 && !name.trim()) {
      setError("Client name is required.");
      return;
    }
    setError("");
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  function back() {
    setError("");
    setStep((s) => Math.max(0, s - 1));
  }

  function pickIndustry(tag: string) {
    setIndustry(tag);
    setChipPop(tag);
    setTimeout(() => setChipPop(null), 320);
  }

  const progressPct = (step / (STEPS.length - 1)) * 100;

  return (
    <div className="animate-fade-in pb-16">
      {/* Mode / Project Switcher Bar */}
      {existingClients.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-paper-border bg-paper-soft px-4 py-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-paper-border bg-white text-ink">
              {isEdit ? <Pencil size={12} /> : <Plus size={13} />}
            </span>
            <div>
              <span className="font-semibold text-ink">
                {isEdit && initialClient ? `Editing project: ${initialClient.name}` : "Adding a new client"}
              </span>
              <span className="ml-2 hidden text-ink-faint sm:inline">
                {isEdit
                  ? "Update any project detail, competitor, scope, or data source."
                  : "Or select an existing client to update its project details."}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isEdit && (
              <button
                type="button"
                onClick={() => router.push("/onboarding")}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                + New client
              </button>
            )}
            <select
              aria-label="Edit existing project"
              value={initialClient?.id ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                router.push(id ? `/onboarding?edit=${encodeURIComponent(id)}` : "/onboarding");
              }}
              className="inp w-auto py-1.5 pl-3 pr-8 text-xs font-medium"
            >
              <option value="">Edit existing project…</option>
              {existingClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.domain ? ` (${c.domain})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Interactive Tactile 5-Step Progress Track */}
      <div className="mb-8 rounded-2xl border border-paper-border bg-white p-3.5 sm:p-4">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-faint">
            Step 0{step + 1} of 0{STEPS.length} · {STEPS[step].label}
          </span>
          <span className="font-mono text-[11px] font-semibold text-ink tnum">
            {Math.round(progressPct)}% complete
          </span>
        </div>

        <div ref={stepperRef} className="relative flex flex-wrap items-center justify-between gap-2">
          {/* Connecting progress rail behind pills on sm+ */}
          <div className="pointer-events-none absolute left-5 right-5 top-1/2 hidden h-[2px] -translate-y-1/2 overflow-hidden rounded-full bg-paper-line md:block">
            <div
              className="h-full rounded-full bg-ink transition-all duration-500 ease-spring"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Shared sliding shadow/highlight frame for active pill */}
          {stepRect.ready && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-ink shadow-[0_0_0_2px_#ffffff,4px_4px_0px_#0a0a0a]"
              style={{
                width: `${stepRect.width}px`,
                height: `${stepRect.height}px`,
                transform: `translate3d(${stepRect.left}px, ${stepRect.top}px, 0)`,
                transition:
                  "transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1), width 320ms cubic-bezier(0.34, 1.56, 0.64, 1), height 320ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            />
          )}

          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const state = i === step ? "active" : i < step ? "done" : "todo";
            return (
              <Magnetic key={s.label} strength={0.16} maxOffset={4}>
                <button
                  ref={setStepRef(i)}
                  type="button"
                  onClick={() => goToStep(i)}
                  className={clsx(
                    "relative z-10 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-all duration-300 ease-spring sm:gap-2 sm:px-3.5 sm:py-2 sm:text-xs",
                    state === "active" && "text-white",
                    state === "done" &&
                      "border border-ink bg-ink text-white hover:-translate-y-0.5 hover:shadow-tactile-xs",
                    state === "todo" &&
                      "border border-paper-border bg-white text-ink-muted hover:-translate-y-0.5 hover:border-ink hover:text-ink hover:shadow-tactile-xs"
                  )}
                >
                  <span
                    className={clsx(
                      "flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px] font-bold",
                      state === "active" && "bg-white text-ink",
                      state === "done" && "bg-white/20 text-white",
                      state === "todo" && "bg-paper-muted text-ink-faint"
                    )}
                  >
                    {state === "done" ? <AnimatedCheckmark size={11} /> : <Icon size={11} />}
                  </span>
                  <span>{s.label}</span>
                </button>
              </Magnetic>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="animate-pop-in mb-5 flex items-center justify-between rounded-xl border-[1.5px] border-ink bg-white px-4 py-3 text-sm font-medium text-ink shadow-tactile-xs">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="font-mono text-xs uppercase tracking-wider text-ink-faint hover:text-ink"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Step 0: Client Details */}
      {step === 0 && (
        <div key="step-0" className="animate-fade-in space-y-6">
          <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line pb-4">
              <div>
                <div className="kicker">01 // Identity &amp; Commercials</div>
                <h3 className="mt-1 text-lg font-bold tracking-[-0.03em] text-ink">Client details</h3>
              </div>
              <span className="rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 font-mono text-[11px] font-medium text-ink-muted">
                * Required to continue
              </span>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Field label="Client name *">
                <input
                  className="inp"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Harbour Dental"
                />
              </Field>

              <Field label="Primary domain">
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
              </Field>

              <div>
                <Field label="Industry">
                  <input
                    className="inp"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g. Healthcare"
                  />
                </Field>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {INDUSTRY_SUGGESTIONS.map((item) => {
                    const active = industry.trim().toLowerCase() === item.toLowerCase();
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => pickIndustry(item)}
                        className={clsx(
                          "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition-all duration-200 ease-spring",
                          active
                            ? "border-ink bg-ink text-white shadow-tactile-xs"
                            : "border-paper-border bg-paper-soft text-ink-muted hover:-translate-y-0.5 hover:border-ink hover:bg-white hover:text-ink",
                          chipPop === item && "scale-95"
                        )}
                      >
                        {active ? `✓ ${item}` : `+ ${item}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Field label="Account manager">
                <MonochromeSelect
                  value={accountManager}
                  onChange={setAccountManager}
                  options={managerOptions}
                  placeholder="Choose an account manager"
                />
              </Field>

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

              <Field label={`Monthly retainer (${currencySymbol})`}>
                {canViewRetainer ? (
                  <NumericStepperField
                    value={retainer}
                    onChange={setRetainer}
                    step={currency === "USD" ? 500 : 10000}
                    min={0}
                    prefix={currencySymbol}
                    suffix="/mo"
                  />
                ) : (
                  <div className="rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5 font-mono text-xs text-ink-muted">
                    Restricted ({activeRole})
                  </div>
                )}
              </Field>
            </div>

            <div className="mt-5">
              <Field label="Scope summary">
                <textarea
                  className="inp"
                  rows={2}
                  value={scope}
                  onChange={(e) => setScope(e.target.value)}
                  placeholder="One crisp line on what the retainer covers."
                />
              </Field>
            </div>
          </div>

          {/* Domain's Competitors Card */}
          <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line pb-4">
              <div>
                <div className="kicker">02 // Domain &amp; Competitors</div>
                <h3 className="mt-1 text-lg font-bold tracking-[-0.03em] text-ink">
                  Domain&apos;s competitor domains
                </h3>
              </div>
              <span className="rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 font-mono text-[11px] font-medium text-ink-muted">
                Unlimited · Optional
              </span>
            </div>
            <div className="mt-5">
              <CompetitorDomainsInput
                competitors={competitors}
                onChange={setCompetitors}
                clientDomain={domain}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E2E2] bg-paper-soft px-5 py-4 text-xs text-ink-soft">
            <strong className="text-ink">Automated Health Reasoning:</strong> Once onboarded, the client&apos;s health score and reasoning are derived automatically from monthly SEO/KPI performance, scope delivery, and coordination tracking — manual score adjustments are disabled.
          </div>
        </div>
      )}

      {/* Step 1: Monthly Scope */}
      {step === 1 && (
        <div key="step-1" className="animate-fade-in">
          <ServiceTable
            kicker="03 // Core Retainer"
            title="Monthly scope"
            description="The services this client buys as part of the retainer. Contracted vs delivered feeds the delivery gap and health."
            rows={scopeRows}
            setRows={setScopeRows}
            allowExpected
          />
        </div>
      )}

      {/* Step 2: Running Add-ons */}
      {step === 2 && (
        <div key="step-2" className="animate-fade-in">
          <ServiceTable
            kicker="04 // Expansion In-Flight"
            title="Running add-ons"
            description="Extra services currently running outside the core retainer. Add any paid add-ons already in flight."
            rows={addonRows}
            setRows={setAddonRows}
            allowExpected
            addon
          />
        </div>
      )}

      {/* Step 3: Data Sources */}
      {step === 3 && (
        <div key="step-3" className="animate-fade-in space-y-6">
          <ClientDrivePanel
            clientId={initialClient?.id}
            clientName={name}
            clientDomain={domain}
            returnPath={initialClient ? `/onboarding?edit=${initialClient.id}` : "/onboarding"}
            value={{
              driveFolderId,
              driveFolderUrl,
              sheet: sheetName,
              sheetId,
              sheetUrl,
            }}
            onChange={(next) => {
              setDriveFolderId(next.driveFolderId);
              setDriveFolderUrl(next.driveFolderUrl);
              setSheetName(next.sheet);
              setSheetId(next.sheetId);
              setSheetUrl(next.sheetUrl);
            }}
          />

          <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-8">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-border bg-paper-soft">
                <FileSpreadsheet size={16} />
              </span>
              <div>
                <div className="kicker">05 // Historical Metrics</div>
                <h3 className="text-base font-bold tracking-[-0.02em]">Upload KPI sheet</h3>
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-faint">
              Upload the centralized sheet (.csv or .xlsx) with weekly or monthly clicks. Weekly rows are summed into months automatically.
            </p>
            <div className="mt-4">
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" onChange={onFile} className="hidden" />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="group flex w-full flex-col items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-ink/30 bg-paper-soft py-8 text-sm font-semibold text-ink transition-all duration-300 ease-spring hover:-translate-y-0.5 hover:border-solid hover:border-ink hover:bg-white hover:shadow-tactile-sm"
              >
                <UploadCloud size={22} className="transition-transform duration-300 ease-spring group-hover:-translate-y-1" />
                <span>{sheetName ? `Replace — ${sheetName}` : "Choose a .csv or .xlsx file"}</span>
                <span className="font-mono text-[11px] font-normal text-ink-faint">
                  Supports weekly or monthly organic clicks
                </span>
              </button>
            </div>
            {parsed && (
              <div className="mt-5 space-y-4 rounded-xl border border-paper-border bg-paper-soft p-4">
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
                  <div className="rounded-xl border border-paper-border bg-white p-3.5 text-xs">
                    <div className="mb-2 font-mono font-semibold text-ink">
                      {previewHistory.length} months detected · {previewHistory[0].month} → {previewHistory[previewHistory.length - 1].month}
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-ink-muted">
                      {previewHistory.slice(-6).map((p) => (
                        <span key={p.month} className="tnum rounded-md border border-paper-border bg-paper-soft px-2 py-0.5 text-[11px]">
                          {p.month}: {p.clicks.toLocaleString()}
                        </span>
                      ))}
                    </div>
                    <button type="button" onClick={applySheet} className="btn-primary mt-3 px-3.5 py-1.5 text-xs">
                      {history.length ? <><Check size={14} /> Applied</> : "Use this data"}
                    </button>
                  </div>
                )}
              </div>
            )}
            {history.length > 0 && !parsed && (
              <div className="mt-3 font-mono text-xs font-medium text-ink">{history.length} months loaded.</div>
            )}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Connector
              name="Google Analytics 4"
              hint="GA4 property ID, e.g. 345678901"
              value={ga4}
              setValue={setGa4}
              on={ga4On}
              setOn={setGa4On}
            />
            <Connector
              name="Google Search Console"
              hint="Site URL, e.g. https://client.com/"
              value={gsc}
              setValue={setGsc}
              on={gscOn}
              setOn={setGscOn}
            />
          </div>
          <p className="text-xs text-ink-faint">
            Live GA4 / GSC sync needs a Google OAuth client (or a service account) — once added, Connect runs the real
            authorization and pulls data on a schedule. For now, connecting records the property so the client is ready.
          </p>
        </div>
      )}

      {/* Step 4: Review & Create / Save */}
      {step === 4 && (
        <div key="step-4" className="animate-fade-in rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-8">
          <div className="border-b border-paper-line pb-4">
            <div className="kicker">06 // Final Check</div>
            <h3 className="mt-1 text-lg font-bold tracking-[-0.03em] text-ink">
              {isEdit ? "Review & save project details" : "Review & create"}
            </h3>
          </div>
          <dl className="mt-5 grid gap-x-8 gap-y-2.5 text-sm sm:grid-cols-2">
            <Row k="Client" v={name || "—"} />
            <Row k="Primary domain" v={normalizeDomain(domain) || domain.trim() || "—"} mono />
            <Row k="Industry" v={industry || "—"} />
            <Row k="Account manager" v={accountManager} />
            <Row
              k="Retainer"
              v={
                canViewRetainer
                  ? `${currencySymbol}${retainer.toLocaleString(moneyLocale)}/mo (${currency})`
                  : `Restricted (${activeRole})`
              }
              mono
            />
            <Row
              k="KPI Targets"
              v="Managed in Forecasting tab"
              mono
            />
            <Row k="Competitors" v={competitors.length ? `${competitors.length} added` : "none yet"} mono />
            <Row k="Scope services" v={`${scopeRows.length}`} mono />
            <Row k="Add-ons" v={`${addonRows.length}`} mono />
            <Row k="KPI history" v={history.length ? `${history.length} months` : "none yet"} mono />
            <Row k="Drive folder" v={driveFolderId ? driveFolderId : "not linked"} mono />
            <Row k="Master SEP sheet" v={sheetName || (sheetId ? sheetId : "not linked")} mono />
            <Row k="GA4" v={ga4On ? ga4 : "not connected"} mono />
            <Row k="GSC" v={gscOn ? gsc : "not connected"} mono />
          </dl>
          {competitors.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                Competitors:
              </span>
              {competitors.map((c) => (
                <span
                  key={c}
                  className="rounded-lg border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[11px] font-medium text-ink"
                >
                  {c}
                </span>
              ))}
            </div>
          )}
          {history.length > 0 && history.length < 13 && (
            <div className="mt-5 rounded-xl border border-ink/20 bg-paper-soft px-4 py-3 text-xs text-ink-muted">
              Less than a year of history — health and action will work, but the forecast will say it needs more data.
            </div>
          )}
        </div>
      )}

      {/* Sticky Action Footer & Live Summary Pill */}
      <div className="sticky bottom-3 z-30 mt-8 pb-[env(safe-area-inset-bottom)] sm:bottom-4">
        <div className="flex flex-col items-stretch justify-between gap-2.5 rounded-2xl border-[1.5px] border-ink bg-white px-3.5 py-3 shadow-tactile sm:flex-row sm:items-center sm:gap-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {step > 0 && (
              <Magnetic strength={0.18} maxOffset={4}>
                <button type="button" onClick={back} className="btn-ghost px-3 py-2 text-xs sm:px-3.5">
                  <ArrowLeft size={14} /> Back
                </button>
              </Magnetic>
            )}
            <div className="inline-flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-paper-border bg-paper-soft px-3 py-1.5 font-mono text-xs text-ink sm:flex-initial">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ink opacity-40" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-ink" />
              </span>
              <span className="font-semibold">{isEdit ? "Editing:" : "Draft:"}</span>
              <span className="max-w-[120px] truncate font-bold sm:max-w-[140px]">{name.trim() || "New client"}</span>
              <span className="text-ink-faint">•</span>
              <span className="tnum shrink-0">
                {canViewRetainer
                  ? `${currencySymbol}${retainer.toLocaleString(moneyLocale)}/mo`
                  : "Targets in Forecasting"}
              </span>
            </div>
          </div>

          <Magnetic strength={0.2} maxOffset={5}>
            {step < STEPS.length - 1 ? (
              <button type="button" onClick={next} className="group btn-primary w-full justify-center sm:w-auto">
                <span>Continue to {STEPS[step].cta}</span>
                <ArrowRight size={16} className="arrow-bounce" />
              </button>
            ) : (
              <button type="button" onClick={submit} disabled={busy} className="group btn-primary w-full justify-center disabled:opacity-50 sm:w-auto">
                <span>
                  {isEdit
                    ? busy
                      ? "Saving…"
                      : "Save project details"
                    : busy
                      ? "Creating…"
                      : "Create client"}
                </span>
                <ArrowRight size={16} className="arrow-bounce" />
              </button>
            )}
          </Magnetic>
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ───────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 border-b border-paper-line py-2">
      <dt className="text-ink-faint">{k}</dt>
      <dd className={clsx("text-right font-semibold text-ink", mono && "font-mono text-xs tnum")}>{v}</dd>
    </div>
  );
}

function ServiceTable({
  kicker, title, description, rows, setRows, allowExpected, addon,
}: {
  kicker: string;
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
    <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-8">
      <div className="border-b border-paper-line pb-4">
        <div className="kicker">{kicker}</div>
        <h3 className="mt-1 text-lg font-bold tracking-[-0.03em] text-ink">{title}</h3>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-faint">{description}</p>
      </div>

      <div className="mt-5 space-y-3.5">
        {rows.length === 0 && (
          <div className="rounded-xl border border-dashed border-paper-border bg-paper-soft py-8 text-center text-sm text-ink-faint">
            No {addon ? "add-ons" : "services"} yet. Add one below.
          </div>
        )}
        {rows.map((r, i) => (
          <div
            key={r.key}
            className="animate-pop-in rounded-xl border border-paper-border bg-paper-soft/60 p-4 transition-all duration-200 hover:border-ink/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold tracking-tight text-ink">{SERVICES[r.key].label}</span>
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                className="rounded-lg p-1.5 text-ink-faint transition-colors hover:bg-white hover:text-ink"
                aria-label={`Remove ${SERVICES[r.key].label}`}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Contracted / mo">
                <input
                  type="number"
                  className="inp font-mono tnum"
                  value={r.contracted}
                  onChange={(e) => update(i, { contracted: Number(e.target.value) })}
                />
              </Field>
              <Field label="Delivered / mo">
                <input
                  type="number"
                  className="inp font-mono tnum"
                  value={r.delivered}
                  onChange={(e) => update(i, { delivered: Number(e.target.value) })}
                />
              </Field>
              <Field label="Price / unit (₹)">
                <input
                  type="number"
                  className="inp font-mono tnum"
                  value={r.pricePerUnit}
                  onChange={(e) => update(i, { pricePerUnit: Number(e.target.value) })}
                />
              </Field>
              {allowExpected && (
                <Field label="Recommended level">
                  <input
                    type="number"
                    className="inp font-mono tnum"
                    value={r.expected}
                    onChange={(e) => update(i, { expected: Number(e.target.value) })}
                  />
                </Field>
              )}
            </div>
            {allowExpected && r.expected > r.contracted && (
              <div className="mt-3">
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
        <div className="mt-5 flex flex-wrap gap-2">
          {available.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setRows([...rows, newRow(k)])}
              className="btn-ghost px-3 py-1.5 text-xs"
            >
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
    <div
      className={clsx(
        "rounded-2xl border bg-white p-5 transition-all duration-300 ease-spring",
        on ? "border-[1.5px] border-ink shadow-tactile-sm" : "border-[#E2E2E2] shadow-card"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link2 size={16} />
          <h3 className="text-sm font-bold tracking-tight">{name}</h3>
        </div>
        {on ? (
          <span className="chip-red">
            <CheckCircle2 size={12} /> Connected
          </span>
        ) : (
          <span className="chip-green">Not connected</span>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="inp flex-1 font-mono text-xs" value={value} onChange={(e) => setValue(e.target.value)} placeholder={hint} />
        {on ? (
          <button type="button" onClick={() => setOn(false)} className="btn-ghost px-3 py-2 text-xs">
            Disconnect
          </button>
        ) : (
          <button type="button" onClick={() => value.trim() && setOn(true)} className="btn-primary px-3 py-2 text-xs">
            Connect
          </button>
        )}
      </div>
    </div>
  );
}

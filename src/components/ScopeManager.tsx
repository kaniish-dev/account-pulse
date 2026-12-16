"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  Bar as ReBar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Archive,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  ExternalLink,
  Globe,
  Layers,
  Link2,
  MapPin,
  Plus,
  Search,
  Shield,
  Smartphone,
  Trash2,
} from "lucide-react";
import type { AccountManager, Client } from "@/lib/types";
import {
  SCOPE_STATUSES,
  SERVICE_MODULES,
  computeScopeSummary,
  type ActivityCadence,
  type ActivityMasterItem,
  type ClientProperty,
  type GeoVisibilityEntry,
  type ScopeImplementationImpact,
  type ScopePlanItem,
  type ScopePriority,
  type ScopeRole,
  type ScopeServiceModule,
  type ScopeStatus,
} from "@/lib/scopeMaster";
import type { ScopeServerPayload } from "@/lib/scopePayload";
import { MonochromeSelect, useSlidingIndicator } from "./Tactile";
import { Bar, HealthMetricTrend, StatTile, Tag } from "./ui";

type SubTab = "dashboard" | "builder" | "implementation" | "catalogue" | "geo";

const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: "dashboard", label: "Dashboard & Progress" },
  { key: "builder", label: "Monthly Scope & Execution" },
  { key: "implementation", label: "Implementation & Impact" },
  { key: "catalogue", label: "Activity Master" },
  { key: "geo", label: "GEO AI Visibility" },
];

const PERIOD_OPTIONS = [
  { value: "2026-12", label: "December 2026 (2026-12)" },
  { value: "2026-11", label: "November 2026 (2026-11)" },
  { value: "2027-01", label: "January 2027 (2027-01)" },
  { value: "all", label: "All periods (cumulative)" },
];

const STATUS_STYLE: Record<ScopeStatus, string> = {
  Completed: "border border-[#16A34A]/25 bg-[#DCFCE7] text-[#16A34A]",
  "In Progress": "border border-ink bg-ink text-white",
  "Awaiting Approval": "border-[1.5px] border-ink bg-paper-muted text-ink",
  "Not Started": "border border-paper-border bg-white text-ink-muted",
  Blocked: "border border-[#DC2626]/25 bg-[#FEE2E2] text-[#DC2626]",
  "Not Applicable": "border border-gray-200 bg-gray-100 text-[#6B7280]",
};

export function ScopeManager({
  clients,
  managers,
  initialClientId,
  initialScope,
}: {
  clients: Client[];
  managers: AccountManager[];
  initialClientId?: string;
  initialScope?: ScopeServerPayload;
}) {
  const defaultClientId =
    clients.find((c) => c.id === initialClientId)?.id ??
    clients.find((c) => c.id === "abcoffee")?.id ??
    clients[0]?.id ??
    "";

  const [clientId, setClientId] = useState(defaultClientId);
  const [period, setPeriod] = useState("2026-12");
  const [serviceFilter, setServiceFilter] = useState<"ALL" | ScopeServiceModule>("ALL");
  const [role, setRole] = useState<ScopeRole>("admin");
  const [tab, setTab] = useState<SubTab>("dashboard");

  const [catalogue, setCatalogue] = useState<ActivityMasterItem[]>(initialScope?.catalogue ?? []);
  const [properties, setProperties] = useState<ClientProperty[]>(initialScope?.properties ?? []);
  const [items, setItems] = useState<ScopePlanItem[]>(initialScope?.items ?? []);
  const [geoVisibility, setGeoVisibility] = useState<GeoVisibilityEntry[]>(initialScope?.geoVisibility ?? []);
  const [implementations, setImplementations] = useState<ScopeImplementationImpact[]>(initialScope?.implementations ?? []);
  const [builderStatusFilter, setBuilderStatusFilter] = useState<
    "ALL" | "Completed" | "Pending" | "Overdue"
  >("ALL");
  const [newImp, setNewImp] = useState({
    taskName: "",
    category: "Technical" as ScopeImplementationImpact["category"],
    discoveredBy: "SEO Team" as "SEO Team" | "Client",
    discoveredDate: "2026-12-01",
    seoDeliveredDate: "2026-12-03",
    clientImplementedDate: "",
    gscClicksPre: "",
    gscClicksPost: "",
    gscImprPre: "",
    gscImprPost: "",
    gaSessionsPre: "",
    gaSessionsPost: "",
    daPre: "",
    daPost: "",
    drPre: "",
    drPost: "",
    notes: "",
  });
  const [portfolioMatrix, setPortfolioMatrix] = useState<
    {
      clientId: string;
      clientName: string;
      accountManager: string;
      deliverables: {
        id: string;
        name: string;
        planned: number | null;
        completed: number | null;
        unit: string;
        notes?: string;
      }[];
      totalPlanned: number;
      totalCompleted: number;
    }[]
  >(initialScope?.portfolioMatrix ?? []);
  const [loading, setLoading] = useState(!initialScope);
  const skippedInitialFetch = useRef(false);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");

  // Expanded plan row + new URL/comment drafts
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState<Record<string, string>>({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});

  // Property add form
  const [showPropForm, setShowPropForm] = useState(false);
  const [propType, setPropType] = useState<ClientProperty["type"]>("Website");
  const [propLabel, setPropLabel] = useState("");
  const [propIdentifier, setPropIdentifier] = useState("");
  const [propCity, setPropCity] = useState("");
  const [propModules, setPropModules] = useState<ScopeServiceModule[]>(["SEO"]);

  // Scope builder add modal/panel
  const [showPicker, setShowPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerService, setPickerService] = useState<"ALL" | ScopeServiceModule>("ALL");
  const [selectedActivityId, setSelectedActivityId] = useState<string>("");
  const [customMode, setCustomMode] = useState(false);
  const [newActName, setNewActName] = useState("");
  const [newActService, setNewActService] = useState<ScopeServiceModule>("SEO");
  const [newActCategory, setNewActCategory] = useState("Custom");
  const [newActUnit, setNewActUnit] = useState("units");
  const [newPlannedQty, setNewPlannedQty] = useState<string>(""); // blank by default!
  const [newCadence, setNewCadence] = useState<ActivityCadence>("Monthly");
  const [newOwner, setNewOwner] = useState(managers[0]?.name ?? "Anadi");
  const [newDueDate, setNewDueDate] = useState("");
  const [newPriority, setNewPriority] = useState<ScopePriority>("Medium");
  const [newNotes, setNewNotes] = useState("");
  const [newWordCount, setNewWordCount] = useState("");
  const [newNiche, setNewNiche] = useState("");
  const [newLinkQuality, setNewLinkQuality] = useState("");
  const [newLinkedServices, setNewLinkedServices] = useState<ScopeServiceModule[]>([]);
  const [newSeparatelyContracted, setNewSeparatelyContracted] = useState(false);
  const [newPropertyId, setNewPropertyId] = useState("");

  // Master catalogue search & editor
  const [catSearch, setCatSearch] = useState("");
  const [catService, setCatService] = useState<"ALL" | ScopeServiceModule>("ALL");
  const [showArchived, setShowArchived] = useState(false);
  const [editingCat, setEditingCat] = useState<Partial<ActivityMasterItem> | null>(null);

  // GEO visibility form
  const [geoPrompt, setGeoPrompt] = useState("");
  const [geoPlatform, setGeoPlatform] = useState<GeoVisibilityEntry["platform"]>("ChatGPT");
  const [geoBrandPresent, setGeoBrandPresent] = useState(false);
  const [geoCitations, setGeoCitations] = useState(0);
  const [geoCitedUrls, setGeoCitedUrls] = useState("");
  const [geoCompetitors, setGeoCompetitors] = useState("");
  const [geoObservedAt, setGeoObservedAt] = useState("2026-12-15");
  const [geoNotes, setGeoNotes] = useState("");

  const { containerRef: tabsRef, setItemRef: setTabRef, rect: tabRect } = useSlidingIndicator<HTMLDivElement>(tab);

  const loadScope = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/scope?clientId=${encodeURIComponent(clientId)}&period=${encodeURIComponent(period)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load scope data.");
      setCatalogue(data.catalogue ?? []);
      setProperties(data.properties ?? []);
      setItems(data.items ?? []);
      setGeoVisibility(data.geoVisibility ?? []);
      setImplementations(data.implementations ?? []);
      setPortfolioMatrix(data.portfolioMatrix ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load scope.");
    } finally {
      setLoading(false);
    }
  }, [clientId, period]);

  useEffect(() => {
    if (!skippedInitialFetch.current && initialScope && clientId === defaultClientId && period === "2026-12") {
      skippedInitialFetch.current = true;
      return;
    }
    loadScope();
  }, [loadScope, initialScope, clientId, defaultClientId, period]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  async function mutate(action: string, payload: Record<string, unknown>, successMsg?: string) {
    setError("");
    const res = await fetch("/api/scope", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, role, payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Action failed.");
      return null;
    }
    await loadScope();
    if (successMsg) notify(successMsg);
    return data;
  }

  const todayISO = "2026-12-15";

  const filteredItems = useMemo(() => {
    const byService =
      serviceFilter === "ALL"
        ? items
        : items.filter(
            (i) => i.service === serviceFilter || i.linkedServices.includes(serviceFilter)
          );
    if (builderStatusFilter === "ALL") return byService;
    if (builderStatusFilter === "Completed") {
      return byService.filter((i) => i.status === "Completed");
    }
    if (builderStatusFilter === "Overdue") {
      return byService.filter(
        (i) =>
          Boolean(i.dueDate) &&
          i.dueDate < todayISO &&
          i.status !== "Completed" &&
          i.status !== "Not Applicable"
      );
    }
    return byService.filter(
      (i) => i.status !== "Completed" && i.status !== "Not Applicable"
    );
  }, [items, serviceFilter, builderStatusFilter]);

  const summary = useMemo(() => computeScopeSummary(filteredItems, todayISO), [filteredItems]);

  const clientOptions = useMemo(
    () =>
      clients.map((c) => ({
        value: c.id,
        label: c.name,
        meta: c.industry,
      })),
    [clients]
  );

  const enabledModules = useMemo(() => {
    const set = new Set<ScopeServiceModule>();
    properties.forEach((p) => p.modules.forEach((m) => set.add(m)));
    return Array.from(set);
  }, [properties]);

  const pickerActivities = useMemo(() => {
    return catalogue.filter((a) => {
      if (a.archived) return false;
      if (pickerService !== "ALL" && a.service !== pickerService) return false;
      if (
        pickerSearch &&
        !(a.name + a.category + a.description).toLowerCase().includes(pickerSearch.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [catalogue, pickerService, pickerSearch]);

  const filteredCatalogue = useMemo(() => {
    return catalogue.filter((a) => {
      if (!showArchived && a.archived) return false;
      if (catService !== "ALL" && a.service !== catService) return false;
      if (
        catSearch &&
        !(a.name + a.category + a.description).toLowerCase().includes(catSearch.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [catalogue, showArchived, catService, catSearch]);

  function selectCatalogueItem(act: ActivityMasterItem) {
    setSelectedActivityId(act.id);
    setCustomMode(false);
    setNewActName(act.name);
    setNewActService(act.service);
    setNewActCategory(act.category);
    setNewActUnit(act.unit);
    setNewCadence(act.cadence);
    setNewLinkedServices(
      act.sharedServices ? [act.service, ...act.sharedServices] : [act.service]
    );
    // Keep planned quantity strictly blank!
    setNewPlannedQty("");
  }

  async function handleAddPlanItem(e: React.FormEvent) {
    e.preventDefault();
    const planned = newPlannedQty.trim() === "" ? null : Number(newPlannedQty);
    const linked = newLinkedServices.length > 0 ? newLinkedServices : [newActService];
    const ok = await mutate(
      "add_plan_item",
      {
        clientId,
        propertyId: newPropertyId || undefined,
        activityId: customMode ? `custom-${Date.now()}` : selectedActivityId,
        service: newActService,
        linkedServices: linked,
        separatelyContracted: newSeparatelyContracted,
        category: newActCategory,
        activityName: newActName,
        plannedQuantity: planned,
        completedQuantity: null,
        unit: newActUnit,
        period: period === "all" ? "2026-12" : period,
        cadence: newCadence,
        owner: newOwner,
        dueDate: newDueDate,
        priority: newPriority,
        notes: newNotes,
        wordCount: newWordCount || undefined,
        niche: newNiche || undefined,
        linkQuality: newLinkQuality || undefined,
        custom: customMode,
      },
      "Added to monthly scope"
    );
    if (ok) {
      setShowPicker(false);
      setNewPlannedQty("");
      setNewNotes("");
      setNewWordCount("");
      setNewNiche("");
      setNewLinkQuality("");
    }
  }

  async function handleAddProperty(e: React.FormEvent) {
    e.preventDefault();
    const ok = await mutate(
      "upsert_property",
      {
        clientId,
        type: propType,
        label: propLabel,
        identifier: propIdentifier,
        city: propCity || undefined,
        modules: propModules,
      },
      "Client property saved"
    );
    if (ok) {
      setShowPropForm(false);
      setPropLabel("");
      setPropIdentifier("");
      setPropCity("");
    }
  }

  async function handleAddGeo(e: React.FormEvent) {
    e.preventDefault();
    const ok = await mutate(
      "add_geo_visibility",
      {
        clientId,
        prompt: geoPrompt,
        platform: geoPlatform,
        brandPresent: geoBrandPresent,
        citationsCount: geoCitations,
        citedUrls: geoCitedUrls
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        competitorMentions: geoCompetitors,
        observedAt: geoObservedAt,
        notes: geoNotes,
      },
      "Observation logged"
    );
    if (ok) {
      setGeoPrompt("");
      setGeoCitations(0);
      setGeoCitedUrls("");
      setGeoCompetitors("");
      setGeoNotes("");
    }
  }

  async function exportReport() {
    const XLSX = await import("xlsx");
    const clientName = clients.find((c) => c.id === clientId)?.name ?? clientId;
    const rows = filteredItems.map((i) => ({
      Client: clientName,
      Period: i.period,
      Service: i.linkedServices.join(" + "),
      SeparatelyContracted: i.separatelyContracted ? "Yes" : "No (Counted once)",
      Category: i.category,
      Activity: i.activityName,
      Planned: i.plannedQuantity === null ? "N/A" : i.plannedQuantity,
      Completed: i.completedQuantity === null ? "N/A" : i.completedQuantity,
      Unit: i.unit,
      Cadence: i.cadence,
      Owner: i.owner,
      DueDate: i.dueDate || "—",
      Status: i.status,
      Priority: i.priority,
      LiveURLs: i.liveUrls.join("; "),
      ListingLocation: i.listingLocation ?? "",
      City: i.city ?? "",
      TargetKeyword: i.targetKeyword ?? "",
    }));
    const wb = XLSX.utils.book_new();
    const wsScope = XLSX.utils.json_to_sheet(
      rows.length ? rows : [{ Client: clientName, Period: period, Note: "No scope items yet" }]
    );
    XLSX.utils.book_append_sheet(wb, wsScope, "Monthly Scope");

    if (geoVisibility.length > 0) {
      const wsGeo = XLSX.utils.json_to_sheet(
        geoVisibility.map((g) => ({
          ObservedAt: g.observedAt,
          Platform: g.platform,
          Prompt: g.prompt,
          BrandPresent: g.brandPresent ? "Yes" : "No",
          Citations: g.citationsCount,
          CitedURLs: g.citedUrls.join("; "),
          Competitors: g.competitorMentions,
          Notes: g.notes,
        }))
      );
      XLSX.utils.book_append_sheet(wb, wsGeo, "GEO Visibility");
    }

    XLSX.writeFile(wb, `account-pulse-scope-${clientId}-${period}.xlsx`);
    notify("Exported XLSX scope report");
  }

  const canManageCatalogue = role === "admin";
  const canEditPlan = role === "admin";
  const canExecute = role === "admin" || role === "team";

  return (
    <div className="animate-fade-in space-y-6">
      {/* Top Control Strip */}
      <div className="rounded-2xl border border-[#E2E2E2] bg-white p-5 shadow-card">
        <div className="grid gap-4 md:grid-cols-[1.3fr_1fr_1fr_auto]">
          <div>
            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
              Client
            </div>
            <MonochromeSelect
              value={clientId}
              onChange={setClientId}
              options={clientOptions}
              placeholder="Select client"
            />
          </div>

          <div>
            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
              Reporting period
            </div>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="inp font-mono text-xs"
            >
              {PERIOD_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
              Access view
            </div>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as ScopeRole)}
              className="inp font-mono text-xs"
            >
              <option value="admin">Admin (Full catalogue &amp; scope)</option>
              <option value="team">Team (Execution &amp; evidence)</option>
              <option value="client">Client (Read-only)</option>
            </select>
          </div>

          <div className="flex items-end">
            <button type="button" onClick={exportReport} className="btn-ghost w-full whitespace-nowrap text-xs">
              <Download size={14} /> Export XLSX
            </button>
          </div>
        </div>

        {/* Properties / Apps / Locations + Service module filters */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-paper-line pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
              Properties &amp; modules:
            </span>
            {properties.length === 0 && (
              <span className="font-mono text-xs text-ink-faint">No properties configured yet (blank setup)</span>
            )}
            {properties.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-paper-border bg-paper-soft px-2.5 py-1 text-xs font-medium text-ink"
              >
                {p.type === "Website" ? (
                  <Globe size={12} />
                ) : p.type === "App" ? (
                  <Smartphone size={12} />
                ) : (
                  <MapPin size={12} />
                )}
                <span>{p.label}</span>
                <span className="font-mono text-[10px] text-ink-faint">[{p.modules.join(" · ") || "None"}]</span>
              </span>
            ))}
            {canEditPlan && (
              <button
                type="button"
                onClick={() => setShowPropForm((v) => !v)}
                className="rounded-lg border border-dashed border-ink/35 px-2.5 py-1 font-mono text-[11px] font-semibold text-ink hover:border-ink hover:bg-paper-soft"
              >
                + Add property / location
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(["ALL", "SEO", "GEO", "ASO", "GMB", "REDDIT"] as const).map((svc) => (
              <button
                key={svc}
                type="button"
                onClick={() => setServiceFilter(svc)}
                className={clsx(
                  "rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-all",
                  serviceFilter === svc
                    ? "bg-ink text-white shadow-tactile-xs"
                    : "border border-paper-border bg-white text-ink-muted hover:border-ink hover:text-ink"
                )}
              >
                {svc === "ALL" ? "All services" : svc === "REDDIT" ? "Reddit" : svc}
              </button>
            ))}
          </div>
        </div>

        {/* Inline add property form */}
        {showPropForm && canEditPlan && (
          <form onSubmit={handleAddProperty} className="animate-pop-in mt-4 rounded-xl border border-ink bg-paper-soft p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
                Add website, eligible app, or GMB location
              </span>
              <button
                type="button"
                onClick={() => setShowPropForm(false)}
                className="font-mono text-xs text-ink-faint hover:text-ink"
              >
                Close
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <select
                value={propType}
                onChange={(e) => {
                  const t = e.target.value as ClientProperty["type"];
                  setPropType(t);
                  if (t === "App") setPropModules(["ASO"]);
                  else if (t === "GMB Location") setPropModules(["GMB"]);
                  else setPropModules(["SEO", "GEO"]);
                }}
                className="inp text-xs"
              >
                <option value="Website">Website</option>
                <option value="App">Mobile App (ASO eligible)</option>
                <option value="GMB Location">GMB / GBP Location</option>
              </select>
              <input
                required
                value={propLabel}
                onChange={(e) => setPropLabel(e.target.value)}
                placeholder="Label (e.g. Main Storefront)"
                className="inp text-xs"
              />
              <input
                value={propIdentifier}
                onChange={(e) => setPropIdentifier(e.target.value)}
                placeholder="URL, Bundle ID, or GBP ID"
                className="inp font-mono text-xs"
              />
              <input
                value={propCity}
                onChange={(e) => setPropCity(e.target.value)}
                placeholder="City (optional)"
                className="inp text-xs"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-ink-faint">Enabled modules:</span>
                {SERVICE_MODULES.map((m) => {
                  const active = propModules.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() =>
                        setPropModules((prev) =>
                          prev.includes(m.key) ? prev.filter((x) => x !== m.key) : [...prev, m.key]
                        )
                      }
                      className={clsx(
                        "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold",
                        active ? "border-ink bg-ink text-white" : "border-paper-border bg-white text-ink-muted"
                      )}
                    >
                      {active ? `✓ ${m.key}` : m.key}
                    </button>
                  );
                })}
              </div>
              <button type="submit" className="btn-primary px-3.5 py-1.5 text-xs">
                Save property
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Role + Demo banners */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          ref={tabsRef}
          className="relative inline-flex flex-wrap gap-1 rounded-2xl border border-paper-border bg-white p-1.5"
        >
          {tabRect.ready && (
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 top-0 z-0 rounded-xl bg-ink shadow-tactile-xs"
              style={{
                width: `${tabRect.width}px`,
                height: `${tabRect.height}px`,
                transform: `translate3d(${tabRect.left}px, ${tabRect.top}px, 0)`,
                transition:
                  "transform 400ms cubic-bezier(0.34, 1.56, 0.64, 1), width 300ms cubic-bezier(0.34, 1.56, 0.64, 1), height 300ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              }}
            />
          )}
          {SUB_TABS.map((t) => (
            <button
              key={t.key}
              ref={setTabRef(t.key)}
              type="button"
              onClick={() => setTab(t.key)}
              className={clsx(
                "relative z-10 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors",
                tab === t.key ? "text-white" : "text-ink-muted hover:text-ink"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === "client" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-paper-border bg-paper-muted px-3 py-1 font-mono text-[11px] font-semibold text-ink">
              <Shield size={12} /> Client read-only mode
            </span>
          )}
          {toast && (
            <span className="animate-pop-in inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1 font-mono text-[11px] font-semibold text-white">
              <Check size={12} /> {toast}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="animate-pop-in rounded-xl border-[1.5px] border-ink bg-white px-4 py-3 text-sm font-medium text-ink shadow-tactile-xs">
          {error}
        </div>
      )}

      {/* TAB 1: Dashboard & Progress */}
      {tab === "dashboard" && (
        <div className="animate-fade-in space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile
              label="Completion rate"
              value={summary.completionRatePct !== null ? `${summary.completionRatePct}%` : "N/A"}
              sub={
                summary.plannedTotal !== null
                  ? `${summary.completedTotal} / ${summary.plannedTotal} units`
                  : "No planned target set"
              }
              emphasis
              active={builderStatusFilter === "Completed"}
              onClick={() => {
                setBuilderStatusFilter("Completed");
                setTab("builder");
              }}
            />
            <StatTile
              label="Scope items"
              value={summary.totalItems}
              sub={
                summary.sharedDedupedCount > 0
                  ? `${summary.sharedDedupedCount} shared SEO+GEO counted once`
                  : `${summary.completedCount} completed`
              }
              active={false}
              onClick={() => {
                setBuilderStatusFilter("ALL");
                setTab("builder");
              }}
            />
            <StatTile
              label="Pending / active"
              value={summary.pendingCount}
              sub={`${summary.blockedCount} blocked`}
              active={builderStatusFilter === "Pending"}
              onClick={() => {
                setBuilderStatusFilter("Pending");
                setTab("builder");
              }}
            />
            <StatTile
              label="Overdue"
              value={summary.overdueCount}
              sub={`As of ${todayISO}`}
              active={builderStatusFilter === "Overdue"}
              onClick={() => {
                setBuilderStatusFilter("Overdue");
                setTab("builder");
              }}
            />
          </div>

          {portfolioMatrix.length > 0 && (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
                <div>
                  <div className="kicker">All Clients Overview · {period}</div>
                  <h3 className="mt-0.5 text-sm font-bold tracking-[-0.02em]">
                    Client-wise Scope Matrix (Click any client to edit)
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-ink-faint">
                  {portfolioMatrix.length} active client accounts
                </span>
              </div>
              <div className="hairline" />
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                      <th className="px-5 py-2.5">Client</th>
                      <th className="py-2.5 pr-4">Account Manager</th>
                      <th className="py-2.5 pr-4">Contracted Monthly Scope Breakdown</th>
                      <th className="px-5 py-2.5 text-right tnum">Delivered / Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {portfolioMatrix.map((row) => (
                      <tr
                        key={row.clientId}
                        onClick={() => setClientId(row.clientId)}
                        className={clsx(
                          "cursor-pointer transition-colors hover:bg-paper-soft",
                          row.clientId === clientId && "bg-paper-soft/90"
                        )}
                      >
                        <td className="px-5 py-3 font-semibold text-ink">
                          {row.clientName}
                          {row.clientId === clientId && (
                            <span className="ml-2 rounded bg-ink px-1.5 py-0.5 font-mono text-[9px] uppercase text-white">
                              Selected
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-ink-faint">
                          {row.accountManager}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1.5">
                            {row.deliverables.map((d) => (
                              <span
                                key={d.id}
                                className="rounded-lg border border-paper-border bg-white px-2 py-0.5 font-mono text-[11px] text-ink"
                              >
                                {d.name}: <strong>{d.planned ?? 0}</strong>
                                {d.notes && d.notes.toLowerCase().includes("actual") ? " (actual)" : ""}
                              </span>
                            ))}
                            {row.deliverables.length === 0 && (
                              <span className="text-ink-faint">No items in {period}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right font-mono font-bold tnum">
                          {row.totalCompleted} / {row.totalPlanned}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {SERVICE_MODULES.map((m) => {
              const s = summary.byService[m.key];
              const isEnabled = enabledModules.includes(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setServiceFilter(m.key);
                    setBuilderStatusFilter("ALL");
                    setTab("builder");
                  }}
                  className="card-interactive card-pad text-left transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold tracking-tight text-ink">{m.title}</span>
                    <Tag>{isEnabled ? "Active" : m.key === "ASO" ? "App-only" : "Optional"}</Tag>
                  </div>
                  <div className="mt-1 text-xs text-ink-faint">{m.subtitle}</div>
                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="tnum text-2xl font-bold text-ink">
                      {s.completionRatePct !== null ? `${s.completionRatePct}%` : "N/A"}
                    </span>
                    <span className="font-mono text-[11px] text-ink-faint tnum">
                      {s.completed} / {s.planned !== null ? s.planned : "N/A"} ({s.items} tasks)
                    </span>
                  </div>
                  <div className="mt-2.5">
                    <Bar value={s.completionRatePct ?? 0} max={100} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Monthly Scope Builder & Execution */}
      {tab === "builder" && (
        <div className="animate-fade-in space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold tracking-[-0.02em]">
                Monthly scope &amp; execution {loading && <span className="font-mono text-xs text-ink-faint">· loading…</span>}
              </h3>
              {builderStatusFilter !== "ALL" && (
                <div className="mt-1 flex items-center gap-2">
                  <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                    Filter: {builderStatusFilter}
                  </span>
                  <button
                    type="button"
                    onClick={() => setBuilderStatusFilter("ALL")}
                    className="font-mono text-[11px] text-ink-faint underline hover:text-ink"
                  >
                    Clear filter ×
                  </button>
                </div>
              )}
              <p className="text-xs text-ink-faint">
                New activities start with blank targets — configure quantities per client and period. Multi-service SEO + GEO items count once unless marked separately contracted.
              </p>
            </div>
            {canEditPlan && (
              <button
                type="button"
                onClick={() => {
                  setShowPicker((v) => !v);
                  if (!selectedActivityId && pickerActivities[0]) {
                    selectCatalogueItem(pickerActivities[0]);
                  }
                }}
                className="btn-primary text-xs"
              >
                <Plus size={15} /> Add activity to scope
              </button>
            )}
          </div>

          {showPicker && canEditPlan && (
            <form onSubmit={handleAddPlanItem} className="animate-pop-in rounded-2xl border-[1.5px] border-ink bg-white p-6 shadow-tactile">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line pb-3">
                <div>
                  <div className="kicker">Scope Builder // Blank Target Start</div>
                  <h4 className="mt-0.5 text-base font-bold">Select from master catalogue or add custom</h4>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomMode((m) => !m);
                      setNewPlannedQty("");
                    }}
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    {customMode ? "Pick from catalogue" : "+ Custom activity"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPicker(false)}
                    className="font-mono text-xs text-ink-faint hover:text-ink"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {!customMode && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                      <input
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Search catalogue activities…"
                        className="inp py-2 pl-9 text-xs"
                      />
                    </div>
                    <select
                      value={pickerService}
                      onChange={(e) => setPickerService(e.target.value as "ALL" | ScopeServiceModule)}
                      className="inp w-auto text-xs"
                    >
                      <option value="ALL">All services</option>
                      <option value="SEO">SEO</option>
                      <option value="GEO">GEO</option>
                      <option value="ASO">ASO</option>
                      <option value="GMB">GMB / GBP</option>
                      <option value="REDDIT">Reddit</option>
                    </select>
                  </div>

                  <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-paper-border bg-paper-soft p-2.5 sm:grid-cols-2">
                    {pickerActivities.map((act) => {
                      const active = selectedActivityId === act.id;
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => selectCatalogueItem(act)}
                          className={clsx(
                            "rounded-xl border p-3 text-left transition-all",
                            active
                              ? "border-ink bg-ink text-white shadow-tactile-xs"
                              : "border-paper-border bg-white text-ink hover:border-ink"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold uppercase opacity-75">
                              {act.service} · {act.category}
                            </span>
                            {act.sharedServices && (
                              <span className="font-mono text-[10px] opacity-80">
                                +{act.sharedServices.join(",")}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs font-bold">{act.name}</div>
                          <div className={clsx("mt-0.5 line-clamp-2 text-[11px]", active ? "text-white/75" : "text-ink-faint")}>
                            {act.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Configurable fields — blank target by default */}
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Activity name</label>
                  <input required value={newActName} onChange={(e) => setNewActName(e.target.value)} className="inp text-xs" />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Service</label>
                  <select
                    value={newActService}
                    onChange={(e) => setNewActService(e.target.value as ScopeServiceModule)}
                    className="inp text-xs"
                  >
                    {SERVICE_MODULES.map((m) => (
                      <option key={m.key} value={m.key}>{m.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">
                    Planned qty (blank = N/A)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newPlannedQty}
                    onChange={(e) => setNewPlannedQty(e.target.value)}
                    placeholder="Leave blank or set target"
                    className="inp font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Unit</label>
                  <input value={newActUnit} onChange={(e) => setNewActUnit(e.target.value)} className="inp text-xs" />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Cadence</label>
                  <select value={newCadence} onChange={(e) => setNewCadence(e.target.value as ActivityCadence)} className="inp text-xs">
                    <option value="Monthly">Monthly</option>
                    <option value="One-time">One-time</option>
                    <option value="Ongoing">Ongoing</option>
                    <option value="Custom">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Owner</label>
                  <select value={newOwner} onChange={(e) => setNewOwner(e.target.value)} className="inp text-xs">
                    {managers.map((m) => (
                      <option key={m.name} value={m.name}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Due date</label>
                  <input type="date" value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} className="inp font-mono text-xs" />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] font-semibold uppercase text-ink-muted">Priority</label>
                  <select value={newPriority} onChange={(e) => setNewPriority(e.target.value as ScopePriority)} className="inp text-xs">
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <input
                  value={newWordCount}
                  onChange={(e) => setNewWordCount(e.target.value)}
                  placeholder="Word count target (optional)"
                  className="inp text-xs"
                />
                <input
                  value={newNiche}
                  onChange={(e) => setNewNiche(e.target.value)}
                  placeholder="Niche criteria (optional)"
                  className="inp text-xs"
                />
                <input
                  value={newLinkQuality}
                  onChange={(e) => setNewLinkQuality(e.target.value)}
                  placeholder="Link quality criteria (optional)"
                  className="inp text-xs"
                />
                <select
                  value={newPropertyId}
                  onChange={(e) => setNewPropertyId(e.target.value)}
                  className="inp text-xs"
                >
                  <option value="">Property / location (optional)</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] uppercase text-ink-faint">Linked services:</span>
                  {SERVICE_MODULES.map((m) => {
                    const active = newLinkedServices.includes(m.key);
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() =>
                          setNewLinkedServices((prev) =>
                            prev.includes(m.key) ? prev.filter((x) => x !== m.key) : [...prev, m.key]
                          )
                        }
                        className={clsx(
                          "rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold",
                          active ? "border-ink bg-ink text-white" : "border-paper-border bg-white text-ink-muted"
                        )}
                      >
                        {m.key}
                      </button>
                    );
                  })}
                  {newLinkedServices.length > 1 && (
                    <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                      <input
                        type="checkbox"
                        checked={newSeparatelyContracted}
                        onChange={(e) => setNewSeparatelyContracted(e.target.checked)}
                      />
                      Count separately per service
                    </label>
                  )}
                </div>
                <button type="submit" className="btn-primary px-4 py-2 text-xs">
                  Add to {period === "all" ? "2026-12" : period}
                </button>
              </div>
            </form>
          )}

          {/* Scope Items List */}
          <div className="card overflow-hidden">
            {filteredItems.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Layers size={22} className="mx-auto text-ink-faint" />
                <div className="mt-2 text-sm font-semibold text-ink">
                  No deliverables planned for this client &amp; period yet
                </div>
                <p className="mt-1 text-xs text-ink-faint">
                  New client plans start blank. Click &ldquo;Add activity to scope&rdquo; to select SEO, GEO, ASO, or GMB activities.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-paper-line">
                {filteredItems.map((item) => {
                  const isOpen = expandedId === item.id;
                  const isOverdue =
                    item.dueDate &&
                    item.dueDate < todayISO &&
                    item.status !== "Completed" &&
                    item.status !== "Not Applicable";
                  return (
                    <li key={item.id} className="p-4 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.linkedServices.map((s) => (
                              <span
                                key={s}
                                className="rounded-md bg-ink px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                              >
                                {s}
                              </span>
                            ))}
                            {item.linkedServices.length > 1 && !item.separatelyContracted && (
                              <Tag>Shared · counted once</Tag>
                            )}
                            {isOverdue && (
                              <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#DC2626]">
                                Overdue
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-ink-faint">
                              {item.category} · {item.cadence}
                            </span>
                          </div>
                          <div className="mt-1.5 text-sm font-bold text-ink">{item.activityName}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-ink-faint">
                            Owner: {item.owner} {item.dueDate ? `· Due ${item.dueDate}` : ""} · {item.priority}
                            {item.liveUrls.length > 0 ? ` · ${item.liveUrls.length} live URL(s)` : ""}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {/* Planned Qty */}
                          <div className="text-right">
                            <div className="font-mono text-[10px] uppercase text-ink-faint">Planned</div>
                            {canEditPlan ? (
                              <input
                                type="number"
                                min={0}
                                value={item.plannedQuantity ?? ""}
                                placeholder="N/A"
                                onChange={(e) => {
                                  const v = e.target.value === "" ? null : Number(e.target.value);
                                  mutate("update_plan_item", {
                                    id: item.id,
                                    plannedQuantity: v,
                                    historyNote: `Planned qty set to ${v ?? "N/A"}`,
                                  });
                                }}
                                className="inp tnum w-16 px-2 py-1 text-right text-xs"
                              />
                            ) : (
                              <div className="tnum text-xs font-semibold">
                                {item.plannedQuantity ?? "N/A"}
                              </div>
                            )}
                          </div>

                          {/* Completed Qty */}
                          <div className="text-right">
                            <div className="font-mono text-[10px] uppercase text-ink-faint">Done ({item.unit})</div>
                            {canExecute ? (
                              <input
                                type="number"
                                min={0}
                                value={item.completedQuantity ?? ""}
                                placeholder="0"
                                onChange={(e) => {
                                  const v = e.target.value === "" ? null : Number(e.target.value);
                                  mutate("update_plan_item", {
                                    id: item.id,
                                    completedQuantity: v,
                                    historyNote: `Completed qty updated to ${v ?? 0}`,
                                  });
                                }}
                                className="inp tnum w-16 px-2 py-1 text-right text-xs"
                              />
                            ) : (
                              <div className="tnum text-xs font-semibold">
                                {item.completedQuantity ?? "—"}
                              </div>
                            )}
                          </div>

                          {/* Status */}
                          <div>
                            <div className="font-mono text-[10px] uppercase text-ink-faint">Status</div>
                            <select
                              disabled={!canExecute}
                              value={item.status}
                              onChange={(e) =>
                                mutate("update_plan_item", {
                                  id: item.id,
                                  status: e.target.value as ScopeStatus,
                                  historyNote: `Status changed to ${e.target.value}`,
                                })
                              }
                              className={clsx(
                                "rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-semibold outline-none",
                                STATUS_STYLE[item.status]
                              )}
                            >
                              {SCOPE_STATUSES.map((st) => (
                                <option key={st} value={st} className="bg-white text-ink">
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => setExpandedId(isOpen ? null : item.id)}
                            className="btn-ghost px-2.5 py-1.5 text-xs"
                            aria-label="Toggle execution details"
                          >
                            {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>

                          {canEditPlan && (
                            <button
                              type="button"
                              onClick={() => mutate("delete_plan_item", { id: item.id }, "Removed from scope")}
                              className="rounded-lg p-1.5 text-ink-faint hover:bg-paper-muted hover:text-ink"
                              aria-label="Delete item"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expanded Execution, Evidence, GMB Fields & Change History */}
                      {isOpen && (
                        <div className="animate-fade-in mt-4 space-y-4 rounded-xl border border-paper-border bg-paper-soft p-4">
                          <div className="grid gap-3 sm:grid-cols-3">
                            <div>
                              <div className="mb-1 font-mono text-[10px] uppercase text-ink-faint">
                                Quality / criteria
                              </div>
                              <div className="text-xs text-ink-muted">
                                {[
                                  item.wordCount && `Words: ${item.wordCount}`,
                                  item.niche && `Niche: ${item.niche}`,
                                  item.linkQuality && `Links: ${item.linkQuality}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ") || "No pre-filled quality thresholds"}
                              </div>
                            </div>
                            <div>
                              <div className="mb-1 font-mono text-[10px] uppercase text-ink-faint">
                                Completion date
                              </div>
                              <div className="font-mono text-xs font-semibold text-ink">
                                {item.completionDate || "—"}
                              </div>
                            </div>
                            <div>
                              <div className="mb-1 font-mono text-[10px] uppercase text-ink-faint">Notes</div>
                              <div className="text-xs text-ink-muted">{item.notes || "—"}</div>
                            </div>
                          </div>

                          {/* GMB-specific details */}
                          {item.linkedServices.includes("GMB") && (
                            <div className="grid gap-3 rounded-xl border border-paper-border bg-white p-3 sm:grid-cols-3">
                              <div>
                                <div className="font-mono text-[10px] uppercase text-ink-faint">Listing / city</div>
                                <div className="mt-0.5 text-xs font-semibold">
                                  {item.listingLocation || "—"} {item.city ? `(${item.city})` : ""}
                                </div>
                              </div>
                              <div>
                                <div className="font-mono text-[10px] uppercase text-ink-faint">Target keyword</div>
                                <div className="mt-0.5 font-mono text-xs">{item.targetKeyword || "—"}</div>
                              </div>
                              <div>
                                <div className="font-mono text-[10px] uppercase text-ink-faint">
                                  Review alert · Asset dep
                                </div>
                                <div className="mt-0.5 text-xs">
                                  {item.reviewAlertStatus ?? "None"} · {item.clientAssetDependency || "None"}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Live URLs */}
                          <div>
                            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase text-ink-faint">
                              Live URLs &amp; evidence
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {item.liveUrls.map((u) => (
                                <a
                                  key={u}
                                  href={u}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-paper-border bg-white px-2.5 py-1 font-mono text-[11px] text-ink hover:border-ink"
                                >
                                  <Link2 size={11} /> {u} <ExternalLink size={10} />
                                </a>
                              ))}
                              {item.liveUrls.length === 0 && (
                                <span className="font-mono text-xs text-ink-faint">No live URLs recorded yet.</span>
                              )}
                            </div>
                            {canExecute && (
                              <div className="mt-2 flex gap-2">
                                <input
                                  value={urlDraft[item.id] ?? ""}
                                  onChange={(e) => setUrlDraft((d) => ({ ...d, [item.id]: e.target.value }))}
                                  placeholder="https://..."
                                  className="inp flex-1 py-1.5 font-mono text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const u = (urlDraft[item.id] ?? "").trim();
                                    if (!u) return;
                                    mutate(
                                      "update_plan_item",
                                      {
                                        id: item.id,
                                        liveUrls: [...item.liveUrls, u],
                                        historyNote: `Added evidence URL: ${u}`,
                                      },
                                      "Evidence URL added"
                                    );
                                    setUrlDraft((d) => ({ ...d, [item.id]: "" }));
                                  }}
                                  className="btn-primary px-3 py-1.5 text-xs"
                                >
                                  Add URL
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Comments + Change history */}
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase text-ink-faint">
                                Comments
                              </div>
                              <ul className="space-y-1 text-xs text-ink-muted">
                                {item.comments.length === 0 && <li className="text-ink-faint">No comments yet.</li>}
                                {item.comments.map((c, idx) => (
                                  <li key={idx} className="rounded-lg bg-white px-2.5 py-1.5 border border-paper-line">
                                    {c}
                                  </li>
                                ))}
                              </ul>
                              {canExecute && (
                                <div className="mt-2 flex gap-2">
                                  <input
                                    value={commentDraft[item.id] ?? ""}
                                    onChange={(e) => setCommentDraft((d) => ({ ...d, [item.id]: e.target.value }))}
                                    placeholder="Add execution note…"
                                    className="inp flex-1 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const c = (commentDraft[item.id] ?? "").trim();
                                      if (!c) return;
                                      mutate("update_plan_item", {
                                        id: item.id,
                                        comments: [...item.comments, c],
                                        historyNote: "Added comment",
                                      });
                                      setCommentDraft((d) => ({ ...d, [item.id]: "" }));
                                    }}
                                    className="btn-ghost px-3 py-1.5 text-xs"
                                  >
                                    Post
                                  </button>
                                </div>
                              )}
                            </div>

                            <div>
                              <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase text-ink-faint">
                                Change history
                              </div>
                              <ul className="max-h-28 space-y-1 overflow-y-auto font-mono text-[11px] text-ink-faint">
                                {item.history.map((h, idx) => (
                                  <li key={idx}>
                                    [{h.at.slice(0, 10)}] ({h.actorRole}) {h.summary}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Activity Master Catalogue */}
      {tab === "catalogue" && (
        <div className="animate-fade-in space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Search master catalogue…"
                  className="inp py-2 pl-9 text-xs"
                />
              </div>
              <select
                value={catService}
                onChange={(e) => setCatService(e.target.value as "ALL" | ScopeServiceModule)}
                className="inp w-auto text-xs"
              >
                <option value="ALL">All services ({catalogue.length})</option>
                <option value="SEO">SEO</option>
                <option value="GEO">GEO</option>
                <option value="ASO">ASO</option>
                <option value="GMB">GMB / GBP</option>
                <option value="REDDIT">Reddit</option>
              </select>
              <label className="inline-flex items-center gap-1.5 font-mono text-xs text-ink-faint">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                />
                Show archived
              </label>
            </div>
            {canManageCatalogue && (
              <button
                type="button"
                onClick={() =>
                  setEditingCat({
                    service: "SEO",
                    category: "Content",
                    name: "",
                    description: "",
                    unit: "units",
                    cadence: "Monthly",
                    evidenceRequirement: "Live URL",
                  })
                }
                className="btn-primary text-xs"
              >
                <Plus size={14} /> New catalogue activity
              </button>
            )}
          </div>

          {editingCat && canManageCatalogue && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await mutate("upsert_catalogue", editingCat, "Catalogue updated");
                if (ok) setEditingCat(null);
              }}
              className="animate-pop-in rounded-2xl border-[1.5px] border-ink bg-white p-5 shadow-tactile"
            >
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-bold">{editingCat.id ? "Edit activity" : "Create activity"}</h4>
                <button type="button" onClick={() => setEditingCat(null)} className="font-mono text-xs text-ink-faint">
                  Cancel
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={editingCat.service ?? "SEO"}
                  onChange={(e) => setEditingCat({ ...editingCat, service: e.target.value as ScopeServiceModule })}
                  className="inp text-xs"
                >
                  {SERVICE_MODULES.map((m) => <option key={m.key} value={m.key}>{m.title}</option>)}
                </select>
                <input
                  required
                  value={editingCat.category ?? ""}
                  onChange={(e) => setEditingCat({ ...editingCat, category: e.target.value })}
                  placeholder="Category"
                  className="inp text-xs"
                />
                <input
                  required
                  value={editingCat.name ?? ""}
                  onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })}
                  placeholder="Activity name"
                  className="inp text-xs"
                />
                <input
                  value={editingCat.unit ?? ""}
                  onChange={(e) => setEditingCat({ ...editingCat, unit: e.target.value })}
                  placeholder="Unit (e.g. blogs, links)"
                  className="inp text-xs"
                />
                <select
                  value={editingCat.cadence ?? "Monthly"}
                  onChange={(e) => setEditingCat({ ...editingCat, cadence: e.target.value as ActivityCadence })}
                  className="inp text-xs"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="One-time">One-time</option>
                  <option value="Ongoing">Ongoing</option>
                  <option value="Custom">Custom</option>
                </select>
                <input
                  value={editingCat.evidenceRequirement ?? ""}
                  onChange={(e) => setEditingCat({ ...editingCat, evidenceRequirement: e.target.value })}
                  placeholder="Evidence requirement"
                  className="inp text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={editingCat.description ?? ""}
                onChange={(e) => setEditingCat({ ...editingCat, description: e.target.value })}
                placeholder="Scope definition"
                className="inp mt-3 text-xs"
              />
              <div className="mt-3 flex justify-end">
                <button type="submit" className="btn-primary px-4 py-1.5 text-xs">
                  Save activity
                </button>
              </div>
            </form>
          )}

          <div className="card overflow-hidden">
            <ul className="divide-y divide-paper-line">
              {filteredCatalogue.map((act) => (
                <li key={act.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-ink px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        {act.service}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-ink-faint">{act.category}</span>
                      {act.suggested && <Tag>Suggested*</Tag>}
                      {act.sharedServices && <Tag>Shared w/ {act.sharedServices.join(", ")}</Tag>}
                      {act.archived && <Tag>Archived</Tag>}
                    </div>
                    <div className="mt-1 text-sm font-bold text-ink">{act.name}</div>
                    <p className="mt-0.5 text-xs text-ink-muted">{act.description}</p>
                    <div className="mt-1 font-mono text-[11px] text-ink-faint">
                      Unit: {act.unit} · Cadence: {act.cadence} · Evidence: {act.evidenceRequirement}
                    </div>
                  </div>
                  {canManageCatalogue && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingCat(act)}
                        className="btn-ghost px-2.5 py-1.5 text-xs"
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => mutate("toggle_archive_catalogue", { id: act.id })}
                        className="btn-ghost px-2.5 py-1.5 text-xs"
                      >
                        <Archive size={13} /> {act.archived ? "Restore" : "Archive"}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* TAB: Implementation & 2-Week Impact */}
      {tab === "implementation" && (
        <div className="animate-fade-in space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <StatTile
              label="Total Tasks Tracked"
              value={implementations.length}
              sub={`${clients.find((c) => c.id === clientId)?.name ?? clientId}`}
              emphasis
            />
            <StatTile
              label="Implemented by Client"
              value={implementations.filter((i) => Boolean(i.clientImplementedDate)).length}
              sub="Live on production"
            />
            <StatTile
              label="Pending Implementation"
              value={implementations.filter((i) => !i.clientImplementedDate).length}
              sub="Delivered by SEO, awaiting push"
            />
            <StatTile
              label="2-Week Window Measured"
              value={
                implementations.filter(
                  (i) => i.clientImplementedDate && (i.gscClicksPost !== null || i.gaSessionsPost !== null)
                ).length
              }
              sub="14d Pre vs Post GSC / GA / DA-DR"
            />
          </div>

          {/* Impact Chart (2-Week Pre vs Post Implementation) */}
          {(() => {
            const chartRows = implementations
              .filter((i) => i.gscClicksPre !== null || i.gaSessionsPre !== null)
              .map((i) => ({
                name: i.taskName.length > 26 ? `${i.taskName.slice(0, 26)}…` : i.taskName,
                "GSC Clicks (Pre 14d)": i.gscClicksPre ?? 0,
                "GSC Clicks (Post 14d)": i.gscClicksPost ?? 0,
                "GA Sessions (Pre 14d)": i.gaSessionsPre ?? 0,
                "GA Sessions (Post 14d)": i.gaSessionsPost ?? 0,
              }));
            return (
              <div className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="kicker">2-Week Post-Implementation Measurement Window</div>
                    <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                      Pre vs Post Implementation Impact Graph (GSC Clicks &amp; GA Sessions)
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-ink-faint">
                    14 days pre-live vs 14 days post-live
                  </span>
                </div>
                {chartRows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-ink-faint">
                    Add implementation metrics below to plot Pre vs Post 2-week GSC &amp; GA impact.
                  </div>
                ) : (
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartRows} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#525252" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#525252" }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: 10,
                            border: "1px solid #0A0A0A",
                            fontSize: 12,
                            fontFamily: "JetBrains Mono, monospace",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <ReBar dataKey="GSC Clicks (Pre 14d)" fill="#A3A3A3" radius={[4, 4, 0, 0]} />
                        <ReBar dataKey="GSC Clicks (Post 14d)" fill="#0A0A0A" radius={[4, 4, 0, 0]} />
                        <ReBar dataKey="GA Sessions (Pre 14d)" fill="#D4D4D4" radius={[4, 4, 0, 0]} />
                        <ReBar dataKey="GA Sessions (Post 14d)" fill="#16A34A" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Log New Implementation & 2-Week Window Metrics */}
          {canExecute && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newImp.taskName.trim()) return;
                await mutate(
                  "upsert_implementation",
                  { clientId, ...newImp },
                  "Implementation task & 2-week window saved."
                );
                setNewImp({
                  ...newImp,
                  taskName: "",
                  gscClicksPre: "",
                  gscClicksPost: "",
                  gscImprPre: "",
                  gscImprPost: "",
                  gaSessionsPre: "",
                  gaSessionsPost: "",
                  daPre: "",
                  daPost: "",
                  drPre: "",
                  drPost: "",
                  notes: "",
                });
              }}
              className="card p-5"
            >
              <div className="kicker">Log Implementation Lifecycle &amp; 2-Week Window</div>
              <h4 className="mt-0.5 text-sm font-bold">
                Add Task Discovery, SEO Delivery, Client Implementation &amp; GSC/GA/DA-DR Impact
              </h4>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  required
                  value={newImp.taskName}
                  onChange={(e) => setNewImp({ ...newImp, taskName: e.target.value })}
                  placeholder="Task / Recommendation..."
                  className="inp py-1.5 text-xs lg:col-span-2"
                />
                <select
                  value={newImp.discoveredBy}
                  onChange={(e) =>
                    setNewImp({ ...newImp, discoveredBy: e.target.value as "SEO Team" | "Client" })
                  }
                  className="inp py-1.5 text-xs"
                >
                  <option value="SEO Team">Discovered: SEO Team</option>
                  <option value="Client">Discovered: Client</option>
                </select>
                <select
                  value={newImp.category}
                  onChange={(e) =>
                    setNewImp({
                      ...newImp,
                      category: e.target.value as ScopeImplementationImpact["category"],
                    })
                  }
                  className="inp py-1.5 text-xs"
                >
                  <option value="Technical">Technical</option>
                  <option value="On-Page">On-Page</option>
                  <option value="Content">Content</option>
                  <option value="GEO / AI">GEO / AI</option>
                  <option value="Off-Page">Off-Page</option>
                </select>
                <input
                  value={newImp.notes}
                  onChange={(e) => setNewImp({ ...newImp, notes: e.target.value })}
                  placeholder="Impact note..."
                  className="inp py-1.5 text-xs"
                />
              </div>

              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <div>
                  <label className="mb-1 block font-mono text-[10px] text-ink-faint">Discovered Date</label>
                  <input
                    type="date"
                    value={newImp.discoveredDate}
                    onChange={(e) => setNewImp({ ...newImp, discoveredDate: e.target.value })}
                    className="inp py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] text-ink-faint">SEO Delivered Date</label>
                  <input
                    type="date"
                    value={newImp.seoDeliveredDate}
                    onChange={(e) => setNewImp({ ...newImp, seoDeliveredDate: e.target.value })}
                    className="inp py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] text-ink-faint">Client Implemented Date</label>
                  <input
                    type="date"
                    value={newImp.clientImplementedDate}
                    onChange={(e) => setNewImp({ ...newImp, clientImplementedDate: e.target.value })}
                    className="inp py-1.5 font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] text-ink-faint">GSC Pre</label>
                    <input
                      type="number"
                      placeholder="Pre"
                      value={newImp.gscClicksPre}
                      onChange={(e) => setNewImp({ ...newImp, gscClicksPre: e.target.value })}
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] text-ink-faint">GSC 2w</label>
                    <input
                      type="number"
                      placeholder="Post"
                      value={newImp.gscClicksPost}
                      onChange={(e) => setNewImp({ ...newImp, gscClicksPost: e.target.value })}
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] text-ink-faint">GA Pre</label>
                    <input
                      type="number"
                      placeholder="Pre"
                      value={newImp.gaSessionsPre}
                      onChange={(e) => setNewImp({ ...newImp, gaSessionsPre: e.target.value })}
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] text-ink-faint">GA 2w</label>
                    <input
                      type="number"
                      placeholder="Post"
                      value={newImp.gaSessionsPost}
                      onChange={(e) => setNewImp({ ...newImp, gaSessionsPost: e.target.value })}
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <div>
                    <label className="mb-1 block font-mono text-[10px] text-ink-faint">DA/DR Pre</label>
                    <input
                      type="number"
                      placeholder="DR"
                      value={newImp.drPre}
                      onChange={(e) => setNewImp({ ...newImp, drPre: e.target.value })}
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-mono text-[10px] text-ink-faint">DR 2w</label>
                    <input
                      type="number"
                      placeholder="Post"
                      value={newImp.drPost}
                      onChange={(e) => setNewImp({ ...newImp, drPost: e.target.value })}
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
              <div className="mt-3 flex justify-end">
                <button type="submit" className="btn-primary px-4 py-2 text-xs">
                  <Plus size={13} /> Save Implementation &amp; Impact
                </button>
              </div>
            </form>
          )}

          {/* Implementation Impact Table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4">
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Implementation Timeline &amp; 2-Week Performance Impact Table ({implementations.length})
              </h3>
            </div>
            <div className="hairline" />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="px-5 py-2.5">Task &amp; Discovery</th>
                    <th className="py-2.5 pr-4">SEO Delivered</th>
                    <th className="py-2.5 pr-4">Client Implemented</th>
                    <th className="py-2.5 pr-4">2-Week Window</th>
                    <th className="py-2.5 pr-4 text-right tnum">GSC Clicks (2w)</th>
                    <th className="py-2.5 pr-4 text-right tnum">GA Sessions (2w)</th>
                    <th className="py-2.5 pr-4 text-right tnum">DA / DR</th>
                    {canEditPlan && <th className="px-4 py-2.5 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {implementations.map((imp) => {
                    const gscDiffPct =
                      imp.gscClicksPre && imp.gscClicksPost !== null
                        ? Math.round(((imp.gscClicksPost - imp.gscClicksPre) / imp.gscClicksPre) * 1000) / 10
                        : null;
                    const gaDiffPct =
                      imp.gaSessionsPre && imp.gaSessionsPost !== null
                        ? Math.round(((imp.gaSessionsPost - imp.gaSessionsPre) / imp.gaSessionsPre) * 1000) / 10
                        : null;
                    const drDiff =
                      imp.drPre !== null && imp.drPost !== null ? imp.drPost - imp.drPre : null;
                    const daysElapsed = imp.clientImplementedDate
                      ? Math.max(
                          0,
                          Math.round(
                            (new Date(todayISO).getTime() - new Date(imp.clientImplementedDate).getTime()) /
                              86400000
                          )
                        )
                      : null;
                    const windowStatus = !imp.clientImplementedDate
                      ? "Awaiting Implementation"
                      : daysElapsed !== null && daysElapsed >= 14
                        ? "2-Week Measured (14d)"
                        : `Measuring (Day ${daysElapsed ?? 0}/14)`;

                    return (
                      <tr key={imp.id} className="hover:bg-paper-soft">
                        <td className="px-5 py-3">
                          <div className="font-semibold text-ink">{imp.taskName}</div>
                          <div className="mt-0.5 font-mono text-[10px] text-ink-faint">
                            Discovered by <strong className="text-ink">{imp.discoveredBy}</strong> · {imp.discoveredDate} · {imp.category}
                          </div>
                          {imp.notes && <div className="mt-0.5 text-[11px] text-ink-soft">{imp.notes}</div>}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] tnum">
                          {imp.seoDeliveredDate ?? "Pending"}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] tnum">
                          {imp.clientImplementedDate ? (
                            <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 font-semibold text-[#16A34A]">
                              {imp.clientImplementedDate}
                            </span>
                          ) : (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                              Pending client push
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[10px]">
                          <span className="rounded border border-paper-border bg-white px-2 py-0.5 font-semibold">
                            {windowStatus}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tnum">
                          <div>
                            {imp.gscClicksPre ?? "—"} → <strong>{imp.gscClicksPost ?? "—"}</strong>
                          </div>
                          {gscDiffPct !== null && <HealthMetricTrend value={gscDiffPct} badge />}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tnum">
                          <div>
                            {imp.gaSessionsPre ?? "—"} → <strong>{imp.gaSessionsPost ?? "—"}</strong>
                          </div>
                          {gaDiffPct !== null && <HealthMetricTrend value={gaDiffPct} badge />}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tnum">
                          <div>
                            DA {imp.daPre ?? "—"}→{imp.daPost ?? "—"} · DR {imp.drPre ?? "—"}→{imp.drPost ?? "—"}
                          </div>
                          {drDiff !== null && <HealthMetricTrend value={drDiff} unit=" DR" badge />}
                        </td>
                        {canEditPlan && (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                mutate("delete_implementation", { id: imp.id }, "Implementation record removed.")
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-faint hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {implementations.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-5 py-8 text-center text-xs text-ink-faint">
                        No implementation timeline items logged for this client yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: GEO AI Visibility Measurement (separate from task completion) */}
      {tab === "geo" && (
        <div className="animate-fade-in space-y-5">
          <div className="rounded-2xl border border-paper-border bg-white p-5">
            <div className="kicker">Measurement &amp; Dependencies</div>
            <h3 className="mt-1 text-base font-bold">GEO &amp; AI Search Visibility Log</h3>
            <p className="mt-1 text-xs text-ink-faint">
              Brand mentions, citations, source coverage and prompt-level visibility are captured separately from activity completion — completed tasks do not guarantee citations, indexing or ranking gains.
            </p>

            {canExecute && (
              <form onSubmit={handleAddGeo} className="mt-4 grid gap-3 sm:grid-cols-4">
                <input
                  required
                  value={geoPrompt}
                  onChange={(e) => setGeoPrompt(e.target.value)}
                  placeholder="Prompt tracked (e.g. Best specialty coffee India)"
                  className="inp sm:col-span-2 text-xs"
                />
                <select
                  value={geoPlatform}
                  onChange={(e) => setGeoPlatform(e.target.value as GeoVisibilityEntry["platform"])}
                  className="inp text-xs"
                >
                  <option value="ChatGPT">ChatGPT</option>
                  <option value="Perplexity">Perplexity</option>
                  <option value="Google AI Overview">Google AI Overview</option>
                  <option value="Claude">Claude</option>
                  <option value="Gemini">Gemini</option>
                </select>
                <input
                  type="date"
                  value={geoObservedAt}
                  onChange={(e) => setGeoObservedAt(e.target.value)}
                  className="inp font-mono text-xs"
                />
                <label className="flex items-center gap-2 rounded-xl border border-paper-border px-3 py-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={geoBrandPresent}
                    onChange={(e) => setGeoBrandPresent(e.target.checked)}
                  />
                  Brand present in answer
                </label>
                <input
                  type="number"
                  min={0}
                  value={geoCitations}
                  onChange={(e) => setGeoCitations(Number(e.target.value))}
                  placeholder="Citations count"
                  className="inp font-mono text-xs"
                />
                <input
                  value={geoCitedUrls}
                  onChange={(e) => setGeoCitedUrls(e.target.value)}
                  placeholder="Cited URLs (comma-separated)"
                  className="inp font-mono text-xs"
                />
                <input
                  value={geoCompetitors}
                  onChange={(e) => setGeoCompetitors(e.target.value)}
                  placeholder="Competitor mentions"
                  className="inp text-xs"
                />
                <input
                  value={geoNotes}
                  onChange={(e) => setGeoNotes(e.target.value)}
                  placeholder="Observation notes"
                  className="inp sm:col-span-3 text-xs"
                />
                <button type="submit" className="btn-primary text-xs">
                  Log observation
                </button>
              </form>
            )}
          </div>

          <div className="card overflow-hidden">
            <ul className="divide-y divide-paper-line">
              {geoVisibility.length === 0 && (
                <li className="px-5 py-8 text-center text-sm text-ink-faint">
                  No GEO prompt observations logged for this client yet.
                </li>
              )}
              {geoVisibility.map((g) => (
                <li key={g.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-ink px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        {g.platform}
                      </span>
                      <span
                        className={clsx(
                          "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold",
                          g.brandPresent
                            ? "border border-[#16A34A]/20 bg-[#DCFCE7] text-[#16A34A]"
                            : "border border-[#DC2626]/20 bg-[#FEE2E2] text-[#DC2626]"
                        )}
                      >
                        {g.brandPresent ? `Brand present · ${g.citationsCount} citations` : "Brand absent"}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-ink-faint tnum">{g.observedAt}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-ink">&ldquo;{g.prompt}&rdquo;</div>
                  <div className="mt-1 text-xs text-ink-muted">
                    {g.competitorMentions && <span>Competitors: {g.competitorMentions} · </span>}
                    {g.notes}
                  </div>
                  {g.citedUrls.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {g.citedUrls.map((u) => (
                        <a
                          key={u}
                          href={u}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-[11px] text-ink underline underline-offset-2"
                        >
                          {u}
                        </a>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  ArrowDownToLine,
  BarChart3,
  FileSpreadsheet,
  Layers,
  Plus,
  Presentation,
  RefreshCw,
  Sparkles,
  Target,
  Upload,
} from "lucide-react";
import { HealthMetricTrend } from "./HealthMetricTrend";
import { PageHeader } from "./PageHeader";
import { useSlidingIndicator } from "./Tactile";
import type { MomDeliverableRow, SepSnapshotSummary } from "@/lib/sepParser";
import type { WowMomReport } from "@/lib/wowMom";
import type { KeywordProjectionRow, projectAuthorityMetric } from "@/lib/keywordForecast";
import {
  KEYWORD_LOCATION_PRESETS,
  type KeywordPlannerRow,
} from "@/lib/keywordPlanner";
import type {
  ClientAuthoritySnapshot,
  ClientContractedFlags,
  CompetitorBenchmark,
  ForecastRevisionRecord,
  MarketEventRecord,
  RolePermissions,
} from "@/lib/opsTypes";

type ReportTab = "wow_mom" | "pptx" | "sep_mom" | "forecasting" | "gkp" | "validation";

interface BlueprintPayload {
  ops: {
    activeRole: string;
    wowMomReports: WowMomReport[];
    momDeliverablesByClient: Record<string, MomDeliverableRow[]>;
    sepSnapshots: SepSnapshotSummary[];
    authorityByClient: Record<string, ClientAuthoritySnapshot>;
    contractedByClient: Record<string, ClientContractedFlags>;
    competitorsByClient: Record<string, CompetitorBenchmark[]>;
    marketEvents: MarketEventRecord[];
    forecastRevisions: ForecastRevisionRecord[];
  };
  permissions: RolePermissions;
  clients: {
    id: string;
    name: string;
    domain: string;
    industry: string;
    managerName: string;
  }[];
  keywordProjectionsByClient: Record<string, KeywordProjectionRow[]>;
  authorityProjectionsByClient: Record<
    string,
    {
      da: ReturnType<typeof projectAuthorityMetric>;
      dr: ReturnType<typeof projectAuthorityMetric>;
      raw: ClientAuthoritySnapshot | null;
    }
  >;
}

const TABS: { id: ReportTab; label: string }[] = [
  { id: "wow_mom", label: "WOW / MOM Analysis" },
  { id: "pptx", label: "PowerPoint (.pptx) Builder" },
  { id: "sep_mom", label: "Master SEP & MOM Deliverables" },
  { id: "forecasting", label: "Keyword, CTR & DA/DR" },
  { id: "gkp", label: "Google Keyword Planner" },
  { id: "validation", label: "6-Step Validation & Versions" },
];

export interface ReportsSheetsStatus {
  configured: boolean;
  serviceAccountEmail: string | null;
  defaultSheetId: string | null;
  defaultRange: string;
  mappings: Record<
    string,
    {
      clientId: string;
      spreadsheetId: string;
      range: string;
      lastSyncedAt?: string;
      lastSheetTitle?: string;
      lastTabCount?: number;
    }
  >;
}

export function ReportsHub({
  initialData,
  initialSheets,
}: {
  initialData?: BlueprintPayload;
  initialSheets?: ReportsSheetsStatus;
}) {
  const [data, setData] = useState<BlueprintPayload | null>(initialData ?? null);
  const [loading, setLoading] = useState(!initialData);
  const [tab, setTab] = useState<ReportTab>("wow_mom");
  const [clientId, setClientId] = useState("lakeview");
  const [cadenceFilter, setCadenceFilter] = useState<"WOW" | "MOM" | "CUSTOM">("WOW");
  const [selectedReportId, setSelectedReportId] = useState<string>("");
  const [querySearch, setQuerySearch] = useState("");
  const [querySegment, setQuerySegment] = useState<"ALL" | "BRANDED" | "NON_BRANDED">("ALL");
  const [customCompare, setCustomCompare] = useState({
    cadence: "WOW" as "WOW" | "MOM",
    previousPeriodLabel: "28 Nov – 4 Dec 2026",
    currentPeriodLabel: "5 Dec – 11 Dec 2026",
    prevClicks: "1236",
    currClicks: "1448",
    prevImpressions: "94647",
    currImpressions: "125066",
    prevUsers: "6263",
    currUsers: "6241",
    prevNonBranded: "365",
    currNonBranded: "379",
    prevAvgPos: "6.4",
    currAvgPos: "6.3",
  });
  const [pptxCadence, setPptxCadence] = useState<"Weekly" | "Monthly">("Weekly");
  const [pptxPeriod, setPptxPeriod] = useState("5 Dec – 11 Dec 2026");
  const [downloadingPptx, setDownloadingPptx] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // SEP inspector / column mapping state
  const [sepFile, setSepFile] = useState<File | null>(null);
  const [sepInspection, setSepInspection] = useState<{
    sheetNames: string[];
    headersBySheet: Record<string, string[]>;
  } | null>(null);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [colMap, setColMap] = useState({
    taskColumn: "",
    totalColumn: "",
    deliveredColumn: "",
    keywordColumn: "",
    volumeColumn: "",
    rankColumn: "",
  });

  // Add keyword state
  const [newKw, setNewKw] = useState({
    keyword: "",
    pageType: "Pillar" as "Pillar" | "Blog",
    searchVolume: "2400",
    currentRank: "14",
    hasAiOverview: true,
  });

  // Authority quick update state
  const [daInput, setDaInput] = useState("");
  const [drInput, setDrInput] = useState("");

  // 6-step validation / competitor / market event state
  const [newComp, setNewComp] = useState({ domain: "", dr: "", estOrganicTraffic: "", visibilityChangePct: "" });
  const [newMktEvent, setNewMktEvent] = useState({ title: "", category: "Google Core Update", notes: "" });
  const [newRev, setNewRev] = useState({
    previousProjectedTraffic: "2800",
    revisedProjectedTraffic: "3100",
    actualObservedTraffic: "2940",
    confidenceLevel: "High" as "High" | "Medium" | "Low",
    revisionReason: "",
    contradictoryEvidence: "",
  });

  // Google Keyword Planner state
  const [gkpSeeds, setGkpSeeds] = useState(
    "wedding venue, wellness spa retreat, specialty coffee, cost segregation"
  );
  const [gkpLocation, setGkpLocation] = useState<string>("2840");
  const [gkpRows, setGkpRows] = useState<KeywordPlannerRow[]>([]);
  const [gkpLoading, setGkpLoading] = useState(false);
  const [gkpMeta, setGkpMeta] = useState<string>("");

  // Live Google Sheets state
  const [sheetsStatus, setSheetsStatus] = useState<ReportsSheetsStatus | null>(initialSheets ?? null);
  const [sheetUrlInput, setSheetUrlInput] = useState("");
  const [sheetRangeInput, setSheetRangeInput] = useState("A1:Z1000");
  const [sheetSyncLoading, setSheetSyncLoading] = useState(false);
  const [livePreview, setLivePreview] = useState<{
    title: string;
    tabs: string[];
    previewTab: string;
    rows: string[][];
  } | null>(null);

  const tabSlider = useSlidingIndicator<HTMLDivElement>(tab);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/blueprint");
      const json = (await res.json()) as BlueprintPayload;
      setData(json);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialData) refresh();
    if (!initialSheets) {
      fetch("/api/google-sheets")
        .then((r) => (r.ok ? r.json() : null))
        .then((s) => {
          if (s?.ok) setSheetsStatus(s);
        })
        .catch(() => null);
    }
  }, [initialData, initialSheets]);

  useEffect(() => {
    if (!sheetsStatus) return;
    const mapped = sheetsStatus.mappings?.[clientId];
    setSheetUrlInput(mapped?.spreadsheetId ?? "");
    setSheetRangeInput(mapped?.range ?? sheetsStatus.defaultRange ?? "A1:Z1000");
    setLivePreview(null);
  }, [clientId, sheetsStatus]);

  useEffect(() => {
    if (!data) return;
    const raw = data.authorityProjectionsByClient[clientId]?.raw;
    setDaInput(raw?.da !== null && raw?.da !== undefined ? String(raw.da) : "");
    setDrInput(raw?.dr !== null && raw?.dr !== undefined ? String(raw.dr) : "");
  }, [clientId, data]);

  async function handleDownloadPptx() {
    setDownloadingPptx(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/reports/pptx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          cadence: pptxCadence,
          periodLabel: pptxPeriod,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        setStatusMsg({ ok: false, text: err.error || "PPTX generation failed" });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const clientSlug =
        data?.clients.find((c) => c.id === clientId)?.name.toLowerCase().replace(/[^a-z0-9]+/g, "_") ||
        clientId;
      a.href = url;
      a.download = `${clientSlug}_${pptxCadence.toLowerCase()}_report.pptx`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg({
        ok: true,
        text: `Downloaded ${pptxCadence} PowerPoint (.pptx) deck for ${clientSlug}.`,
      });
    } catch (e) {
      setStatusMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Failed to download PPTX",
      });
    } finally {
      setDownloadingPptx(false);
    }
  }

  async function handleWowUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("action", "import_wow_mom");
    form.append("clientId", clientId);
    form.append("cadence", cadenceFilter === "MOM" ? "MOM" : "WOW");
    form.append("file", file);
    const res = await fetch("/api/blueprint", { method: "POST", body: form });
    const json = (await res.json()) as BlueprintPayload & { error?: string };
    if (res.ok) {
      setData(json);
      setStatusMsg({ ok: true, text: `Imported ${file.name} into WOW/MOM reports.` });
    } else {
      setStatusMsg({ ok: false, text: json.error || "WOW/MOM import failed" });
    }
  }

  async function handleInspectSep(file: File) {
    setSepFile(file);
    const form = new FormData();
    form.append("action", "inspect_sep");
    form.append("file", file);
    const res = await fetch("/api/blueprint", { method: "POST", body: form });
    const json = (await res.json()) as {
      inspection?: { sheetNames: string[]; headersBySheet: Record<string, string[]> };
      error?: string;
    };
    if (res.ok && json.inspection) {
      setSepInspection(json.inspection);
      setSelectedSheet(json.inspection.sheetNames[0] || "");
      setStatusMsg({
        ok: true,
        text: `Scanned ${json.inspection.sheetNames.length} sheet(s) in ${file.name}. Verify optional column map or click Import SEP.`,
      });
    } else {
      setStatusMsg({ ok: false, text: json.error || "Could not inspect workbook" });
    }
  }

  async function handleTestGoogleSheet() {
    if (!sheetUrlInput.trim()) return;
    setSheetSyncLoading(true);
    setStatusMsg(null);
    try {
      const qs = new URLSearchParams({
        probe: "1",
        spreadsheetId: sheetUrlInput.trim(),
      });
      if (sheetRangeInput.trim()) qs.set("range", sheetRangeInput.trim());
      const res = await fetch(`/api/google-sheets?${qs.toString()}`);
      const json = (await res.json()) as {
        ok?: boolean;
        title?: string;
        tabs?: string[];
        resolvedRange?: string;
        previewRows?: string[][];
        error?: string;
      };
      if (res.ok && json.ok) {
        setLivePreview({
          title: json.title || sheetUrlInput.trim(),
          tabs: json.tabs ?? [],
          previewTab: json.resolvedRange || sheetRangeInput,
          rows: json.previewRows ?? [],
        });
        setStatusMsg({
          ok: true,
          text: `Connected live to "${json.title}" (${json.tabs?.length ?? 0} tabs).`,
        });
      } else {
        setStatusMsg({ ok: false, text: json.error || "Could not read Google Sheet." });
      }
    } finally {
      setSheetSyncLoading(false);
    }
  }

  async function handleSyncGoogleSheet() {
    if (!sheetUrlInput.trim()) return;
    setSheetSyncLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/google-sheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_client",
          clientId,
          spreadsheetId: sheetUrlInput.trim(),
          range: sheetRangeInput.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        title?: string;
        tabs?: string[];
        previewTab?: string;
        previewRows?: string[][];
        mappings?: NonNullable<typeof sheetsStatus>["mappings"];
        counts?: { tabs: number; wowKpis: number; tasks: number; keywords: number; momRows: number };
      };
      if (res.ok && json.ok) {
        if (json.mappings && sheetsStatus) {
          setSheetsStatus({ ...sheetsStatus, mappings: json.mappings });
        }
        setLivePreview({
          title: json.title || sheetUrlInput.trim(),
          tabs: json.tabs ?? [],
          previewTab: json.previewTab || sheetRangeInput,
          rows: json.previewRows ?? [],
        });
        await refresh();
        setStatusMsg({
          ok: true,
          text: `Live synced "${json.title}" (${json.counts?.tabs ?? 0} tabs · ${json.counts?.wowKpis ?? 0} WOW KPIs · ${json.counts?.tasks ?? 0} tasks · ${json.counts?.keywords ?? 0} keywords).`,
        });
      } else {
        setStatusMsg({ ok: false, text: json.error || "Live Google Sheet sync failed." });
      }
    } finally {
      setSheetSyncLoading(false);
    }
  }

  async function handleImportSep() {
    if (!sepFile) return;
    const form = new FormData();
    form.append("action", "import_sep");
    form.append("clientId", clientId);
    form.append("file", sepFile);
    if (selectedSheet) {
      form.append(
        "mapping",
        JSON.stringify({
          sheetName: selectedSheet,
          ...colMap,
        })
      );
    }
    const res = await fetch("/api/blueprint", { method: "POST", body: form });
    const json = (await res.json()) as BlueprintPayload & {
      snapshot?: SepSnapshotSummary;
      error?: string;
    };
    if (res.ok) {
      setData(json);
      setStatusMsg({
        ok: true,
        text: json.snapshot?.isDuplicateOfSnapshotId
          ? `Duplicate workbook detected (${json.snapshot.fileName}); read-only snapshot retained without overwriting.`
          : `Imported SEP snapshot (${json.snapshot?.momDeliverables.length ?? 0} MOM rows, ${json.snapshot?.keywords.length ?? 0} keywords).`,
      });
    } else {
      setStatusMsg({ ok: false, text: json.error || "SEP import failed" });
    }
  }

  async function postBlueprintAction(payload: Record<string, unknown>, msg: string) {
    const res = await fetch("/api/blueprint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as BlueprintPayload & { error?: string };
    if (res.ok) {
      setData(json);
      setStatusMsg({ ok: true, text: msg });
    } else {
      setStatusMsg({ ok: false, text: json.error || "Action failed" });
    }
  }

  async function runGkpLookup(mode: "search_volume" | "keyword_ideas") {
    const keywords = gkpSeeds
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (keywords.length === 0) return;
    setGkpLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/keyword-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          keywords,
          locationCode: gkpLocation === "global" ? null : Number(gkpLocation),
          languageCode: "en",
        }),
      });
      const json = (await res.json()) as {
        rows?: KeywordPlannerRow[];
        costUsd?: number;
        source?: string;
        fallbackNotice?: string;
        error?: string;
      };
      if (!res.ok) {
        setGkpMeta(json.error || "Keyword Planner request failed");
        setStatusMsg({ ok: false, text: json.error || "Keyword Planner request failed" });
        return;
      }
      setGkpRows(json.rows ?? []);
      setGkpMeta(
        json.fallbackNotice ||
          `${json.source ?? "Google Ads"} · ${(json.rows ?? []).length} keyword(s)${
            typeof json.costUsd === "number" ? ` · API cost $${json.costUsd.toFixed(4)}` : ""
          }`
      );
      setStatusMsg({
        ok: true,
        text: `Loaded ${(json.rows ?? []).length} keywords (${json.source ?? "Planner"}).`,
      });
    } catch (e) {
      setStatusMsg({
        ok: false,
        text: e instanceof Error ? e.message : "Keyword Planner lookup error",
      });
    } finally {
      setGkpLoading(false);
    }
  }

  async function handleGkpUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setGkpLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/keyword-planner", { method: "POST", body: form });
      const json = (await res.json()) as {
        rows?: KeywordPlannerRow[];
        source?: string;
        error?: string;
      };
      if (!res.ok) {
        setStatusMsg({ ok: false, text: json.error || "Could not parse GKP file" });
        return;
      }
      setGkpRows(json.rows ?? []);
      setGkpMeta(`Imported ${file.name} (${(json.rows ?? []).length} keywords)`);
      setStatusMsg({
        ok: true,
        text: `Imported ${(json.rows ?? []).length} keywords from ${file.name}.`,
      });
    } finally {
      setGkpLoading(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="p-8 font-mono text-xs text-ink-faint">
        Loading Reports, SEP, &amp; Forecasting engine…
      </div>
    );
  }

  const activeClient = data.clients.find((c) => c.id === clientId) ?? data.clients[0];
  const allClientReports = data.ops.wowMomReports.filter((r) => r.clientId === clientId);
  const clientReports =
    cadenceFilter === "CUSTOM"
      ? allClientReports
      : allClientReports.filter((r) => r.cadence === cadenceFilter);
  const activeReport =
    clientReports.find((r) => r.id === selectedReportId) ??
    clientReports[0] ??
    null;
  const momRows = data.ops.momDeliverablesByClient[clientId] ?? [];
  const kwRows = data.keywordProjectionsByClient[clientId] ?? [];
  const authProj = data.authorityProjectionsByClient[clientId];
  const contracted = data.ops.contractedByClient[clientId];

  const filteredQueries = (activeReport?.queries ?? [])
    .filter((q) => {
      if (querySegment === "BRANDED" && !q.isBranded) return false;
      if (querySegment === "NON_BRANDED" && q.isBranded) return false;
      if (querySearch.trim() && !q.query.toLowerCase().includes(querySearch.toLowerCase())) {
        return false;
      }
      return true;
    })
    .slice(0, 25);
  const pageRows = (activeReport?.pages ?? []).slice(0, 22);

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Reporting & Forecasting"
        title="WOW/MOM, SEP & PowerPoint Decks"
        description="Week-over-Week & Month-over-Month performance, Master SEP & Google Sheets sync, keyword forecasts, and .pptx reports."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="inp w-auto py-1.5 pr-8 font-medium"
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.managerName})
                </option>
              ))}
            </select>
            <button type="button" onClick={refresh} className="btn-ghost px-3 py-1.5 text-xs">
              <RefreshCw size={13} /> Sync
            </button>
          </div>
        }
      />

      {statusMsg && (
        <div
          className={clsx(
            "mb-5 rounded-xl border px-4 py-2.5 font-mono text-xs",
            statusMsg.ok
              ? "border-[#16A34A]/30 bg-[#DCFCE7]/50 text-[#16A34A]"
              : "border-[#DC2626]/30 bg-[#FEE2E2]/50 text-[#DC2626]"
          )}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        ref={tabSlider.containerRef}
        className="relative mb-6 inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-paper-border bg-white p-1"
      >
        {tabSlider.rect.ready && (
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 z-0 rounded-lg bg-ink shadow-tactile-xs"
            style={{
              width: `${tabSlider.rect.width}px`,
              height: `${tabSlider.rect.height}px`,
              transform: `translate3d(${tabSlider.rect.left}px, ${tabSlider.rect.top}px, 0)`,
              transition:
                "transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1), width 280ms cubic-bezier(0.34, 1.56, 0.64, 1), height 280ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        )}
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={tabSlider.setItemRef(t.id)}
            type="button"
            onClick={() => setTab(t.id)}
            className={clsx(
              "relative z-10 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              tab === t.id
                ? tabSlider.rect.ready
                  ? "text-white"
                  : "bg-ink text-white"
                : "text-ink-soft hover:text-ink"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: WOW / MOM ANALYSIS */}
      {tab === "wow_mom" && (
        <div className="space-y-6">
          <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="kicker">Mode</span>
              {([
                { key: "WOW", label: "WOW (Weekly)" },
                { key: "MOM", label: "MOM (Monthly)" },
                { key: "CUSTOM", label: "Custom Comparison" },
              ] as const).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setCadenceFilter(m.key);
                    setSelectedReportId("");
                  }}
                  className={clsx(
                    "rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-all",
                    cadenceFilter === m.key
                      ? "border-ink bg-ink text-white shadow-tactile-xs"
                      : "border-paper-border bg-white text-ink-soft hover:border-ink/40"
                  )}
                >
                  {m.label}
                </button>
              ))}
              {clientReports.length > 1 && cadenceFilter !== "CUSTOM" && (
                <select
                  value={activeReport?.id ?? ""}
                  onChange={(e) => setSelectedReportId(e.target.value)}
                  className="inp ml-1 w-auto py-1 font-mono text-xs"
                >
                  {clientReports.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.cadence}: {r.previousPeriodLabel} → {r.currentPeriodLabel}
                    </option>
                  ))}
                </select>
              )}
              {activeReport && cadenceFilter !== "CUSTOM" && (
                <span className="ml-2 font-mono text-xs text-ink-faint">
                  {activeReport.previousPeriodLabel} → {activeReport.currentPeriodLabel}
                </span>
              )}
            </div>

            <label className="btn-ghost cursor-pointer px-3 py-1.5 text-xs">
              <Upload size={13} />
              Import WOW/MOM .xlsx
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleWowUpload}
              />
            </label>
          </div>

          {cadenceFilter === "CUSTOM" && (
            <div className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="kicker">Custom WOW / MOM Period Comparison</div>
                  <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                    Compare Any Two Custom Periods ({activeClient?.name})
                  </h3>
                </div>
                <select
                  value={customCompare.cadence}
                  onChange={(e) =>
                    setCustomCompare({ ...customCompare, cadence: e.target.value as "WOW" | "MOM" })
                  }
                  className="inp w-auto py-1.5 font-mono text-xs"
                >
                  <option value="WOW">Custom WOW</option>
                  <option value="MOM">Custom MOM</option>
                </select>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Previous Period Label
                  </label>
                  <input
                    value={customCompare.previousPeriodLabel}
                    onChange={(e) =>
                      setCustomCompare({ ...customCompare, previousPeriodLabel: e.target.value })
                    }
                    className="inp py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Current Period Label
                  </label>
                  <input
                    value={customCompare.currentPeriodLabel}
                    onChange={(e) =>
                      setCustomCompare({ ...customCompare, currentPeriodLabel: e.target.value })
                    }
                    className="inp py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Clicks (Prev → Curr)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      value={customCompare.prevClicks}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, prevClicks: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={customCompare.currClicks}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, currClicks: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Impressions (Prev → Curr)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      value={customCompare.prevImpressions}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, prevImpressions: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={customCompare.currImpressions}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, currImpressions: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Organic Users (Prev → Curr)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      value={customCompare.prevUsers}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, prevUsers: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={customCompare.currUsers}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, currUsers: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Non-Branded Clicks (Prev → Curr)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      value={customCompare.prevNonBranded}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, prevNonBranded: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={customCompare.currNonBranded}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, currNonBranded: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                    Avg Position (Prev → Curr)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="0.1"
                      value={customCompare.prevAvgPos}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, prevAvgPos: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      step="0.1"
                      value={customCompare.currAvgPos}
                      onChange={(e) =>
                        setCustomCompare({ ...customCompare, currAvgPos: e.target.value })
                      }
                      className="inp py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      postBlueprintAction(
                        {
                          action: "add_custom_wow_mom",
                          clientId,
                          cadence: customCompare.cadence,
                          previousPeriodLabel: customCompare.previousPeriodLabel,
                          currentPeriodLabel: customCompare.currentPeriodLabel,
                          kpis: [
                            { metric: "Organic Users (GA4)", section: "Overall", unit: "count", previousValue: Number(customCompare.prevUsers) || 0, currentValue: Number(customCompare.currUsers) || 0 },
                            { metric: "Overall Organic Clicks", section: "Overall", unit: "count", previousValue: Number(customCompare.prevClicks) || 0, currentValue: Number(customCompare.currClicks) || 0 },
                            { metric: "Overall Impressions", section: "Overall", unit: "count", previousValue: Number(customCompare.prevImpressions) || 0, currentValue: Number(customCompare.currImpressions) || 0 },
                            { metric: "Non-Branded Clicks", section: "Branded vs Non-Branded", unit: "count", previousValue: Number(customCompare.prevNonBranded) || 0, currentValue: Number(customCompare.currNonBranded) || 0 },
                            { metric: "Avg Position", section: "Overall", unit: "rank", previousValue: Number(customCompare.prevAvgPos) || 0, currentValue: Number(customCompare.currAvgPos) || 0, invertTrend: true },
                          ],
                        },
                        `Saved custom ${customCompare.cadence} comparison for ${activeClient?.name}.`
                      );
                      setCadenceFilter(customCompare.cadence);
                    }}
                    className="btn-primary w-full py-2 text-xs"
                  >
                    Apply &amp; Save Custom {customCompare.cadence}
                  </button>
                </div>
              </div>
            </div>
          )}

          {!activeReport ? (
            <div className="card p-6 text-sm text-ink-faint">
              No {cadenceFilter} comparison uploaded for {activeClient?.name} yet — import an .xlsx workbook or use the{" "}
              <button
                type="button"
                onClick={() => setCadenceFilter("CUSTOM")}
                className="font-semibold text-ink underline"
              >
                Custom Comparison
              </button>{" "}
              toggle above.
            </div>
          ) : (
            <>
              {/* KPI Table */}
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 sm:py-4">
                  <div className="flex items-center gap-2">
                    <BarChart3 size={16} />
                    <h3 className="text-base font-bold tracking-[-0.02em]">
                      {activeReport.cadence} KPI Comparison ({activeClient?.name})
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-ink-faint">
                    SEP &amp; LIVE SHEETS / GSC SOURCE
                  </span>
                </div>
                <div className="hairline" />
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                        <th className="px-5 py-2.5">Metric</th>
                        <th className="py-2.5 pr-4">Section</th>
                        <th className="py-2.5 pr-4 text-right tnum">{activeReport.previousPeriodLabel}</th>
                        <th className="py-2.5 pr-4 text-right tnum">{activeReport.currentPeriodLabel}</th>
                        <th className="py-2.5 pr-4 text-right tnum">Diff</th>
                        <th className="px-5 py-2.5 text-right">% Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {activeReport.kpis.map((k) => {
                        const effectiveTrend =
                          k.pctChange === null
                            ? null
                            : k.invertTrend
                            ? -(k.pctChange)
                            : k.pctChange;
                        return (
                          <tr key={k.metric} className="hover:bg-paper-soft">
                            <td className="px-5 py-3 font-medium text-ink">{k.metric}</td>
                            <td className="py-3 pr-4 font-mono text-xs text-ink-faint">{k.section}</td>
                            <td className="py-3 pr-4 text-right font-mono text-xs tnum">
                              {k.previousValue ?? "—"}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs font-semibold tnum">
                              {k.currentValue ?? "—"}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono text-xs tnum">
                              {k.diff !== null ? (k.diff > 0 ? `+${k.diff}` : k.diff) : "—"}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <HealthMetricTrend
                                value={effectiveTrend}
                                unit="%"
                                badge
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Insights at a glance + Queries */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="card p-5">
                  <div className="kicker text-[#16A34A]">What Is Working</div>
                  <ul className="mt-3 space-y-2 text-sm text-ink-soft">
                    {activeReport.whatsWorking.map((w, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="font-mono text-[#16A34A]">▲</span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="card p-5">
                  <div className="kicker text-[#DC2626]">Worth Watching</div>
                  <ul className="mt-3 space-y-2 text-sm text-ink-soft">
                    {activeReport.worthWatching.length > 0 ? (
                      activeReport.worthWatching.map((w, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-mono text-[#DC2626]">▼</span>
                          <span>{w}</span>
                        </li>
                      ))
                    ) : (
                      <li className="text-ink-faint">No material declines flagged in this period.</li>
                    )}
                  </ul>
                </div>
              </div>

              {/* Top 20+ Query & Page Movement Breakdown */}
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <h3 className="text-base font-bold tracking-[-0.02em]">
                      Query Breakdown (Top {filteredQueries.length} · Clicks, Impressions &amp; Position)
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-faint">
                      Showing top ranked/GSC queries for {activeClient?.name} ({activeReport.queries.length} loaded).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(["ALL", "BRANDED", "NON_BRANDED"] as const).map((seg) => (
                      <button
                        key={seg}
                        type="button"
                        onClick={() => setQuerySegment(seg)}
                        className={clsx(
                          "rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold",
                          querySegment === seg
                            ? "border-ink bg-ink text-white"
                            : "border-paper-border bg-white text-ink-soft hover:border-ink/40"
                        )}
                      >
                        {seg === "ALL" ? "All" : seg === "BRANDED" ? "Branded" : "Non-Branded"}
                      </button>
                    ))}
                    <input
                      value={querySearch}
                      onChange={(e) => setQuerySearch(e.target.value)}
                      placeholder="Filter queries..."
                      className="inp w-44 py-1 text-xs"
                    />
                  </div>
                </div>
                <div className="hairline" />
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                        <th className="px-5 py-2.5"># · Query</th>
                        <th className="py-2.5 pr-4">Segment</th>
                        <th className="py-2.5 pr-4 text-right tnum">Prev Clicks</th>
                        <th className="py-2.5 pr-4 text-right tnum">Curr Clicks</th>
                        <th className="py-2.5 pr-4 text-right">Clicks Diff</th>
                        <th className="py-2.5 pr-4 text-right tnum">Impr (Prev → Curr)</th>
                        <th className="px-5 py-2.5 text-right tnum">Pos (Prev → Curr)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {filteredQueries.map((q, idx) => (
                        <tr key={`${q.query}-${idx}`} className="hover:bg-paper-soft">
                          <td className="px-5 py-2.5 font-medium">
                            <span className="mr-2 font-mono text-[11px] text-ink-faint tnum">{idx + 1}.</span>
                            {q.query}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-xs text-ink-faint">
                            {q.isBranded ? "Branded" : "Non-Branded"}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono text-xs tnum">{q.prevClicks}</td>
                          <td className="py-2.5 pr-4 text-right font-mono text-xs font-semibold tnum">{q.currClicks}</td>
                          <td className="py-2.5 pr-4 text-right">
                            <HealthMetricTrend value={q.clicksDiff} unit="" badge />
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono text-xs text-ink-soft tnum">
                            {q.prevImpressions.toLocaleString()} → {q.currImpressions.toLocaleString()}
                          </td>
                          <td className="px-5 py-2.5 text-right font-mono text-xs tnum text-ink-soft">
                            {q.prevPosition ?? "—"} → {q.currPosition ?? "—"}
                          </td>
                        </tr>
                      ))}
                      {filteredQueries.length === 0 && (
                        <tr>
                          <td colSpan={7} className="px-5 py-8 text-center text-xs text-ink-faint">
                            No queries match for {activeClient?.name}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Page Breakdown */}
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 sm:py-4">
                  <div>
                    <h3 className="text-base font-bold tracking-[-0.02em]">
                      Page Movement Breakdown ({pageRows.length} URLs)
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-faint">
                      Core landing pages and blog URL performance ({activeReport.previousPeriodLabel} → {activeReport.currentPeriodLabel}).
                    </p>
                  </div>
                </div>
                <div className="hairline" />
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                        <th className="px-5 py-2.5">Page URL / Path</th>
                        <th className="py-2.5 pr-4">Type</th>
                        <th className="py-2.5 pr-4 text-right tnum">Prev Clicks</th>
                        <th className="py-2.5 pr-4 text-right tnum">Curr Clicks</th>
                        <th className="py-2.5 pr-4 text-right">Clicks Diff</th>
                        <th className="px-5 py-2.5 text-right tnum">Impressions (Prev → Curr)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-paper-line">
                      {pageRows.map((p, idx) => (
                        <tr key={`${p.url}-${idx}`} className="hover:bg-paper-soft">
                          <td className="px-5 py-2.5 font-mono text-xs font-medium text-ink">{p.url}</td>
                          <td className="py-2.5 pr-4">
                            <span className="rounded border border-paper-border bg-paper-soft px-2 py-0.5 font-mono text-[10px] font-semibold">
                              {p.isBlog ? "Blog" : "Core"}
                            </span>
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono text-xs tnum">{p.prevClicks}</td>
                          <td className="py-2.5 pr-4 text-right font-mono text-xs font-semibold tnum">{p.currClicks}</td>
                          <td className="py-2.5 pr-4 text-right">
                            <HealthMetricTrend value={p.clicksDiff} unit="" badge />
                          </td>
                          <td className="px-5 py-2.5 text-right font-mono text-xs text-ink-soft tnum">
                            {p.prevImpressions.toLocaleString()} → {p.currImpressions.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                      {pageRows.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-5 py-8 text-center text-xs text-ink-faint">
                            No page-level breakdown available for {activeClient?.name}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PPTX BUILDER */}
      {tab === "pptx" && (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="card p-6">
            <div className="flex items-center gap-2">
              <Presentation size={18} />
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Generate Branded Client PowerPoint (.pptx)
              </h3>
            </div>
            <p className="mt-1.5 text-sm text-ink-soft">
              Exports an editable 16:9 PowerPoint report for the selected client.
              Internal agency margins and private notes are excluded from client exports.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                  Deck Cadence
                </label>
                <select
                  value={pptxCadence}
                  onChange={(e) => setPptxCadence(e.target.value as "Weekly" | "Monthly")}
                  className="inp"
                >
                  <option value="Weekly">Weekly SEO Performance (WOW)</option>
                  <option value="Monthly">Monthly Executive Review (MOM)</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                  Reporting Window Label
                </label>
                <input
                  value={pptxPeriod}
                  onChange={(e) => setPptxPeriod(e.target.value)}
                  className="inp"
                />
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-paper-border bg-paper-soft p-4">
              <div className="kicker">Contracted Slide Guardrails ({activeClient?.name})</div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {contracted &&
                  Object.entries(contracted).map(([k, enabled]) => (
                    <span
                      key={k}
                      className={clsx(
                        "rounded-full border px-2.5 py-0.5 font-mono text-[11px]",
                        enabled
                          ? "border-ink bg-ink text-white"
                          : "border-paper-border bg-white text-ink-faint line-through"
                      )}
                    >
                      {k}
                    </span>
                  ))}
              </div>
              <p className="mt-2 text-xs text-ink-faint">
                Only contracted sections enabled above are included in the generated `.pptx`. Role permission (`{data.ops.activeRole}`):{" "}
                <strong className="text-ink">
                  {data.permissions.canGeneratePptx ? "Authorized to export" : "Restricted (switch role in Team Ops)"}
                </strong>
              </p>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={downloadingPptx || !data.permissions.canGeneratePptx}
                onClick={handleDownloadPptx}
                className="btn-primary px-5 py-2.5 text-sm disabled:opacity-50"
              >
                <ArrowDownToLine size={15} />
                {downloadingPptx ? "Building .pptx deck…" : `Download ${pptxCadence} .pptx Deck`}
              </button>
            </div>
          </div>

          <div className="card p-6">
            <div className="kicker">Included Slide Sequence</div>
            <ol className="mt-3 space-y-1.5 font-mono text-xs text-ink-soft">
              <li>01. Branded Dark Cover ({activeClient?.name} · {pptxPeriod})</li>
              <li>02. Agenda (auto-filtered to contracted services)</li>
              <li>03. Tasks Accomplished So Far</li>
              <li>04. {pptxCadence} KPIs ~ SEO Table (Prev vs Curr vs % Change)</li>
              <li>05. Insights At a Glance (What’s Working / Worth Watching)</li>
              <li>06. Category &amp; Branded vs Non-Branded Breakdown</li>
              <li>07. Top Queries ~ Dip Watchlist</li>
              <li>08. Non-Branded Visibility ~ Wins</li>
              <li>09. Blogs &amp; Content Impact (when contracted)</li>
              <li>10–11. Pillar &amp; Blog Keywords + Targets</li>
              <li>12. AI First Growth ~ GEO &amp; Radar 37 (when contracted)</li>
              <li>13. DA / DR Authority Projections &amp; PageSpeed M/D</li>
              <li>14. MOM Deliverables Reconciliation (when contracted)</li>
              <li>15. Tasks Dependency (Client vs Obbserv)</li>
              <li>16. 3-Pillar Delivery Summary (Client-safe, no margins)</li>
              <li>17–18. Way Ahead &amp; Thank You!</li>
            </ol>
          </div>
        </div>
      )}

      {/* TAB 3: MASTER SEP IMPORT & MOM DELIVERABLES */}
      {tab === "sep_mom" && (
        <div className="space-y-6">
          {/* Live Google Sheets Read-Only Sync */}
          <div className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="kicker">Live Read-Only Sync · Google Sheets API v4</div>
                <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                  Live Google Sheet Connection ({activeClient?.name})
                </h3>
                <p className="mt-1 text-xs text-ink-faint">
                  Share any client Master SEP Google Sheet as <strong>Viewer</strong> with{" "}
                  <code className="rounded bg-paper-soft px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    {sheetsStatus?.serviceAccountEmail || "GOOGLE_SERVICE_ACCOUNT_FILE not configured"}
                  </code>{" "}
                  to read live KPIs, Task Tracker, and Keywords without modifying source sheets.
                </p>
              </div>
              {sheetsStatus?.mappings?.[clientId]?.lastSyncedAt && (
                <span className="rounded-full bg-[#DCFCE7] px-3 py-1 font-mono text-[11px] font-semibold text-[#16A34A]">
                  Synced {sheetsStatus.mappings[clientId].lastSyncedAt?.slice(0, 16).replace("T", " ")} UTC
                </span>
              )}
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-[1.6fr_1fr_auto_auto]">
              <input
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder="Paste Google Sheet URL or Spreadsheet ID..."
                className="inp font-mono text-xs"
              />
              <input
                value={sheetRangeInput}
                onChange={(e) => setSheetRangeInput(e.target.value)}
                placeholder="Sheet1!A1:Z1000"
                className="inp font-mono text-xs"
              />
              <button
                type="button"
                disabled={sheetSyncLoading || !sheetUrlInput.trim()}
                onClick={handleTestGoogleSheet}
                className="btn-ghost px-3.5 py-2 text-xs disabled:opacity-40"
              >
                Test Sheet
              </button>
              <button
                type="button"
                disabled={sheetSyncLoading || !sheetUrlInput.trim()}
                onClick={handleSyncGoogleSheet}
                className="btn-primary px-4 py-2 text-xs disabled:opacity-40"
              >
                {sheetSyncLoading ? "Syncing…" : "Sync Live Sheet"}
              </button>
            </div>

            {livePreview && (
              <div className="mt-4 rounded-xl border border-paper-border bg-paper-soft p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono text-xs font-semibold text-ink">
                    {livePreview.title} · Preview ({livePreview.previewTab})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {livePreview.tabs.slice(0, 8).map((t) => (
                      <span
                        key={t}
                        className="rounded border border-paper-border bg-white px-2 py-0.5 font-mono text-[10px] text-ink-soft"
                      >
                        {t}
                      </span>
                    ))}
                    {livePreview.tabs.length > 8 && (
                      <span className="font-mono text-[10px] text-ink-faint">
                        +{livePreview.tabs.length - 8} more tabs
                      </span>
                    )}
                  </div>
                </div>
                {livePreview.rows.length > 0 && (
                  <div className="mt-2.5 overflow-x-auto rounded-lg border border-paper-border bg-white">
                    <table className="w-full text-left font-mono text-[11px]">
                      <tbody>
                        {livePreview.rows.slice(0, 6).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            className={rIdx === 0 ? "border-b border-paper-line bg-paper-soft font-semibold" : "border-b border-paper-line/60"}
                          >
                            {row.slice(0, 6).map((cell, cIdx) => (
                              <td key={cIdx} className="max-w-[180px] truncate px-2.5 py-1.5">
                                {cell || "—"}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <FileSpreadsheet size={16} />
                  <h3 className="text-base font-bold tracking-[-0.02em]">
                    Master SEP Ingestion &amp; Column Mapper (Read-Only Snapshot)
                  </h3>
                </div>
                <p className="mt-1 text-xs text-ink-faint">
                  Supports VIP Shaadi 25-tab SEP `.xlsx` (`MOM Deliverables`, `Task Tracker`, `New Pillar Page Keywords Ranking`, `New Blog Keywords Ranking`, `Brand Information`) or custom `.xlsx`/`.csv`. Preserves upload history &amp; catches identical duplicates via SHA-256.
                </p>
              </div>
              <label className="btn-primary cursor-pointer px-4 py-2 text-xs">
                <Upload size={13} />
                Select SEP .xlsx / .csv
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleInspectSep(f);
                  }}
                />
              </label>
            </div>

            {sepInspection && (
              <div className="mt-4 rounded-xl border border-ink/20 bg-paper-soft p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono text-xs font-semibold text-ink">
                    Column Mapper — {sepFile?.name} ({sepInspection.sheetNames.length} sheets detected)
                  </div>
                  <button
                    type="button"
                    onClick={handleImportSep}
                    className="btn-primary px-3.5 py-1.5 text-xs"
                  >
                    Import Snapshot Now
                  </button>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-4">
                  <select
                    value={selectedSheet}
                    onChange={(e) => setSelectedSheet(e.target.value)}
                    className="inp py-1.5 text-xs"
                  >
                    {sepInspection.sheetNames.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    value={colMap.taskColumn}
                    onChange={(e) => setColMap({ ...colMap, taskColumn: e.target.value })}
                    className="inp py-1.5 text-xs"
                  >
                    <option value="">Auto-detect Task / Deliverable col</option>
                    {(sepInspection.headersBySheet[selectedSheet] ?? []).map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                  <select
                    value={colMap.keywordColumn}
                    onChange={(e) => setColMap({ ...colMap, keywordColumn: e.target.value })}
                    className="inp py-1.5 text-xs"
                  >
                    <option value="">Auto-detect Keyword col</option>
                    {(sepInspection.headersBySheet[selectedSheet] ?? []).map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                  <select
                    value={colMap.rankColumn}
                    onChange={(e) => setColMap({ ...colMap, rankColumn: e.target.value })}
                    className="inp py-1.5 text-xs"
                  >
                    <option value="">Auto-detect Rank col</option>
                    {(sepInspection.headersBySheet[selectedSheet] ?? []).map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* MOM Deliverables Table */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="flex items-center gap-2">
                <Layers size={16} />
                <h3 className="text-base font-bold tracking-[-0.02em]">
                  MOM Deliverables ({activeClient?.name})
                </h3>
              </div>
              <span className="font-mono text-[11px] text-ink-faint">
                VIP Shaadi SEP Format: Sr. No. · Tasks · Total No. · Delivered · Difference · Remarks
              </span>
            </div>
            <div className="hairline" />
            {momRows.length === 0 ? (
              <div className="p-6 text-sm text-ink-faint">
                No MOM Deliverables uploaded for {activeClient?.name}. Import a SEP workbook above or view Lakeview / VIP Shaadi.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                      <th className="px-5 py-2.5">Sr. No.</th>
                      <th className="py-2.5 pr-4">Tasks</th>
                      <th className="py-2.5 pr-4 text-right tnum">Total No.</th>
                      <th className="py-2.5 pr-4 text-right tnum">Delivered</th>
                      <th className="py-2.5 pr-4 text-right tnum">Difference</th>
                      <th className="px-5 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {momRows.map((m, idx) => (
                      <tr key={`${m.srNo}-${idx}`} className="hover:bg-paper-soft">
                        <td className="px-5 py-3 font-mono text-xs text-ink-faint">{m.srNo}</td>
                        <td className="py-3 pr-4 font-medium">{m.task}</td>
                        <td className="py-3 pr-4 text-right font-mono text-xs tnum">{m.totalNo ?? "N/A"}</td>
                        <td className="py-3 pr-4 text-right font-mono text-xs font-semibold tnum">{m.delivered ?? "N/A"}</td>
                        <td className="py-3 pr-4 text-right font-mono text-xs tnum">
                          <span
                            className={clsx(
                              "rounded-full px-2 py-0.5 font-semibold",
                              (m.difference ?? 0) === 0
                                ? "bg-[#DCFCE7] text-[#16A34A]"
                                : "bg-amber-100 text-amber-800"
                            )}
                          >
                            {m.difference ?? "N/A"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-xs text-ink-soft">{m.remarks || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {data.ops.sepSnapshots.length > 0 && (
            <div className="card p-5">
              <div className="kicker">Imported SEP Snapshots History ({data.ops.sepSnapshots.length})</div>
              <div className="mt-3 space-y-2">
                {data.ops.sepSnapshots.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-paper-border px-4 py-2.5 font-mono text-xs"
                  >
                    <span>
                      <strong>{s.fileName}</strong> · {s.sheetNames.length} tabs · {s.momDeliverables.length} MOM rows · {s.keywords.length} keywords
                    </span>
                    <span className="text-ink-faint">
                      {s.isDuplicateOfSnapshotId ? "Duplicate (read-only preserved)" : s.importedAt.slice(0, 16)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: KEYWORD PROJECTION, CTR CURVES & DA/DR FORECASTING */}
      {tab === "forecasting" && (
        <div className="space-y-6">
          {/* Independent DA & DR Projection Section (Blueprint Section 9) */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-5">
              <div className="kicker">Moz DA Independent Projection</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold tnum">
                  {authProj?.da.currentScore ?? "Insufficient Data"}
                </span>
                <span className="font-mono text-xs text-ink-faint">
                  Tier {authProj?.da.tierLabel}
                </span>
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                Expected gain: <strong>{authProj?.da.expectedGain}</strong> over{" "}
                <strong>{authProj?.da.timeframeLabel}</strong> → Target:{" "}
                <strong className="font-mono">{authProj?.da.projectedNextRange}</strong>
              </p>
            </div>

            <div className="card p-5">
              <div className="kicker">Ahrefs DR Independent Projection</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold tnum">
                  {authProj?.dr.currentScore ?? "Insufficient Data"}
                </span>
                <span className="font-mono text-xs text-ink-faint">
                  Tier {authProj?.dr.tierLabel}
                </span>
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                Expected gain: <strong>{authProj?.dr.expectedGain}</strong> over{" "}
                <strong>{authProj?.dr.timeframeLabel}</strong> → Target:{" "}
                <strong className="font-mono">{authProj?.dr.projectedNextRange}</strong>
              </p>
            </div>

            <div className="card p-5">
              <div className="kicker">Update Client DA / DR</div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  placeholder="DA (0-100)"
                  value={daInput}
                  onChange={(e) => setDaInput(e.target.value)}
                  className="inp py-1.5 font-mono text-xs"
                />
                <input
                  type="number"
                  placeholder="DR (0-100)"
                  value={drInput}
                  onChange={(e) => setDrInput(e.target.value)}
                  className="inp py-1.5 font-mono text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  postBlueprintAction(
                    {
                      action: "update_authority",
                      clientId,
                      da: daInput === "" ? null : Number(daInput),
                      dr: drInput === "" ? null : Number(drInput),
                    },
                    `Updated DA/DR projection inputs for ${activeClient?.name}.`
                  )
                }
                className="btn-primary mt-3 w-full py-1.5 text-xs"
              >
                Recalculate Independent DA/DR
              </button>
            </div>
          </div>

          {/* Keyword Target Rules + CTR Curves */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Target size={16} />
                  <h3 className="text-base font-bold tracking-[-0.02em]">
                    Keyword Target Projection &amp; CTR Modeling (Pos 1–10 Supplied Curves)
                  </h3>
                </div>
                <p className="mt-1 text-xs text-ink-faint">
                  Projects target rankings and estimated clicks across All SERPs and AI Overview CTR curves.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-6">
              <input
                placeholder="Add keyword..."
                value={newKw.keyword}
                onChange={(e) => setNewKw({ ...newKw, keyword: e.target.value })}
                className="inp py-1.5 text-xs sm:col-span-2"
              />
              <select
                value={newKw.pageType}
                onChange={(e) =>
                  setNewKw({ ...newKw, pageType: e.target.value as "Pillar" | "Blog" })
                }
                className="inp py-1.5 text-xs"
              >
                <option value="Pillar">Pillar</option>
                <option value="Blog">Blog</option>
              </select>
              <input
                type="number"
                placeholder="Volume"
                value={newKw.searchVolume}
                onChange={(e) => setNewKw({ ...newKw, searchVolume: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <input
                placeholder="Rank or >100"
                value={newKw.currentRank}
                onChange={(e) => setNewKw({ ...newKw, currentRank: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newKw.keyword.trim()) return;
                  postBlueprintAction(
                    {
                      action: "add_keyword",
                      clientId,
                      ...newKw,
                      searchVolume: Number(newKw.searchVolume) || 0,
                    },
                    `Added keyword "${newKw.keyword}" to ${activeClient?.name}.`
                  );
                  setNewKw({ ...newKw, keyword: "" });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={13} /> Add
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pr-4">Keyword</th>
                    <th className="py-2.5 pr-4">Type / Intent</th>
                    <th className="py-2.5 pr-4 text-right tnum">Volume</th>
                    <th className="py-2.5 pr-4 text-right tnum">Curr Rank</th>
                    <th className="py-2.5 pr-4">Bucket</th>
                    <th className="py-2.5 pr-4">Target</th>
                    <th className="py-2.5 pr-4">CTR Curve</th>
                    <th className="py-2.5 text-right tnum">P1 / P2 / P3 / P4 Traffic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {kwRows.map((k) => (
                    <tr key={k.keyword} className="hover:bg-paper-soft">
                      <td className="py-3 pr-4 font-medium">
                        {k.keyword}
                        {k.isOutlier && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] text-amber-800">
                            Outlier
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-faint">
                        {k.pageType} · {k.intent}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tnum">
                        {k.searchVolume?.toLocaleString() ?? "N/A"}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-xs tnum">
                        {k.currentRank ?? k.rankStatus}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{k.bucket}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full border border-ink/20 bg-paper-soft px-2 py-0.5 font-mono text-[11px] font-semibold">
                          {k.targetLabel}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-ink-faint">
                        {k.ctrMode === "with_ai_overview" ? (
                          <span className="inline-flex items-center gap-1 text-ink">
                            <Sparkles size={11} /> AI Overview
                          </span>
                        ) : (
                          "All SERPs"
                        )}
                      </td>
                      <td className="py-3 text-right font-mono text-xs tnum">
                        {k.periods
                          .map((p) => (p.projectedTraffic !== null ? p.projectedTraffic : "N/A"))
                          .join(" / ")}
                      </td>
                    </tr>
                  ))}
                  {kwRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-xs text-ink-faint">
                        No keywords tracked yet for {activeClient?.name}. Import a SEP workbook or add one above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {/* TAB: GOOGLE KEYWORD PLANNER */}
      {tab === "gkp" && (
        <div className="space-y-6">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="kicker">Google Ads Keyword Research · DataForSEO Live + GKP Export</div>
                <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                  Google Keyword Planner
                </h3>
                <p className="mt-1 text-xs text-ink-faint">
                  Query live Google Ads Search Volume, Competition Index, and Top-of-Page CPC Bids via DataForSEO, or upload a native Google Keyword Planner `.csv` / `.tsv` / `.xlsx` export and push keywords directly into {activeClient?.name}&rsquo;s forecast.
                </p>
              </div>
              <label className="btn-ghost cursor-pointer px-3 py-1.5 text-xs">
                <Upload size={13} />
                Upload GKP .csv / .xlsx
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.xls"
                  className="hidden"
                  onChange={handleGkpUpload}
                />
              </label>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-[2fr_1fr]">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                  Seed Keywords (comma or newline separated)
                </label>
                <textarea
                  rows={2}
                  value={gkpSeeds}
                  onChange={(e) => setGkpSeeds(e.target.value)}
                  placeholder="Enter keywords to check search volume or discover related ideas..."
                  className="inp text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-ink-faint">
                  Target Location (Google Ads)
                </label>
                <select
                  value={gkpLocation}
                  onChange={(e) => setGkpLocation(e.target.value)}
                  className="inp text-xs"
                >
                  {KEYWORD_LOCATION_PRESETS.map((p) => (
                    <option
                      key={p.label}
                      value={p.locationCode === null ? "global" : String(p.locationCode)}
                    >
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={gkpLoading}
                onClick={() => runGkpLookup("search_volume")}
                className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
              >
                <Target size={13} />
                {gkpLoading ? "Querying Live Data…" : "Get Search Volume"}
              </button>
              <button
                type="button"
                disabled={gkpLoading}
                onClick={() => runGkpLookup("keyword_ideas")}
                className="btn-ghost px-4 py-2 text-xs disabled:opacity-50"
              >
                <Sparkles size={13} />
                Discover Keyword Ideas
              </button>
            </div>
            {gkpMeta && (
              <div className="mt-3 rounded-xl border border-paper-border bg-paper-soft px-3.5 py-2.5 font-mono text-[11px] text-ink-soft">
                {gkpMeta}
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
              <span className="text-sm font-bold">Planner Results ({gkpRows.length})</span>
              {gkpRows.length > 0 && (
                <span className="font-mono text-[11px] text-ink-faint">
                  Click + Add to Forecast to include a keyword in projections
                </span>
              )}
            </div>
            <div className="hairline" />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="px-5 py-2.5">Keyword</th>
                    <th className="py-2.5 pr-4 text-right tnum">Avg Monthly Searches</th>
                    <th className="py-2.5 pr-4">Competition</th>
                    <th className="py-2.5 pr-4 text-right tnum">Comp. Index</th>
                    <th className="py-2.5 pr-4 text-right tnum">Top Bid (Low–High)</th>
                    <th className="px-5 py-2.5 text-right">Forecast Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {gkpRows.map((r) => (
                    <tr key={r.keyword} className="hover:bg-paper-soft">
                      <td className="px-5 py-2.5 font-medium text-ink">
                        {r.keyword}
                        <span className="ml-2 font-mono text-[10px] text-ink-faint">{r.source}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-bold tnum">
                        {r.avgMonthlySearches !== null ? r.avgMonthlySearches.toLocaleString() : "N/A"}
                      </td>
                      <td className="py-2.5 pr-4 font-mono">
                        <span
                          className={clsx(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            r.competition === "HIGH"
                              ? "bg-[#FEE2E2] text-[#DC2626]"
                              : r.competition === "MEDIUM"
                              ? "bg-amber-100 text-amber-800"
                              : r.competition === "LOW"
                              ? "bg-[#DCFCE7] text-[#16A34A]"
                              : "bg-gray-100 text-ink-faint"
                          )}
                        >
                          {r.competition ?? "—"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tnum">
                        {r.competitionIndex !== null ? `${r.competitionIndex}/100` : "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono tnum">
                        {r.lowTopOfPageBid !== null || r.highTopOfPageBid !== null
                          ? `$${r.lowTopOfPageBid?.toFixed(2) ?? "—"} – $${r.highTopOfPageBid?.toFixed(2) ?? "—"}`
                          : r.cpc !== null
                          ? `$${r.cpc.toFixed(2)}`
                          : "—"}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            postBlueprintAction(
                              {
                                action: "add_keyword",
                                clientId,
                                keyword: r.keyword,
                                pageType: "Pillar",
                                searchVolume: r.avgMonthlySearches ?? 0,
                                currentRank: "Not in Top 100",
                                hasAiOverview: false,
                              },
                              `Sent "${r.keyword}" (Vol ${r.avgMonthlySearches ?? 0}) to ${activeClient?.name} forecast.`
                            )
                          }
                          className="btn-ghost px-2.5 py-1 text-[11px]"
                        >
                          <Plus size={11} /> Add to Forecast
                        </button>
                      </td>
                    </tr>
                  ))}
                  {gkpRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-ink-faint">
                        Run &ldquo;Get Search Volume&rdquo;, &ldquo;Discover Keyword Ideas&rdquo;, or upload a Google Keyword Planner CSV/XLSX above.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: 6-STEP PROJECTION VALIDATION, COMPETITORS & FORECAST VERSIONING (PRD §6.1 & §7) */}
      {tab === "validation" && (
        <div className="space-y-6">
          {/* Step 1: Competitor Benchmarks (Ahrefs manual export / domain tracking) */}
          <div className="card p-5">
            <div className="kicker">Step 1 // Competitor Intelligence</div>
            <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
              Competitor Benchmarking ({activeClient?.name})
            </h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-5">
              <input
                placeholder="competitor.com"
                value={newComp.domain}
                onChange={(e) => setNewComp({ ...newComp, domain: e.target.value })}
                className="inp py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="DR"
                value={newComp.dr}
                onChange={(e) => setNewComp({ ...newComp, dr: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <input
                type="number"
                placeholder="Est. Organic Traffic"
                value={newComp.estOrganicTraffic}
                onChange={(e) => setNewComp({ ...newComp, estOrganicTraffic: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <input
                type="number"
                placeholder="Visibility % Chg"
                value={newComp.visibilityChangePct}
                onChange={(e) => setNewComp({ ...newComp, visibilityChangePct: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newComp.domain.trim()) return;
                  postBlueprintAction(
                    { action: "add_competitor", clientId, ...newComp },
                    `Added competitor benchmark (${newComp.domain}).`
                  );
                  setNewComp({ domain: "", dr: "", estOrganicTraffic: "", visibilityChangePct: "" });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={13} /> Add Competitor
              </button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2 pr-4">Competitor Domain</th>
                    <th className="py-2 pr-4 text-right tnum">DR</th>
                    <th className="py-2 pr-4 text-right tnum">Est. Organic Traffic</th>
                    <th className="py-2 pr-4 text-right">Visibility Chg</th>
                    <th className="py-2">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {(data.ops.competitorsByClient[clientId] ?? []).map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-4 font-medium">{c.domain}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tnum">{c.dr ?? "N/A"}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tnum">
                        {c.estOrganicTraffic?.toLocaleString() ?? "N/A"}
                      </td>
                      <td className="py-2.5 pr-4 text-right">
                        <HealthMetricTrend value={c.visibilityChangePct} unit="%" badge />
                      </td>
                      <td className="py-2.5 font-mono text-ink-faint">{c.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Step 3: Google & Industry Market Intelligence */}
          <div className="card p-5">
            <div className="kicker">Step 3 // Google &amp; Industry Market Intelligence</div>
            <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
              Algorithm Updates, SERP Volatility &amp; Tracking Events
            </h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              <select
                value={newMktEvent.category}
                onChange={(e) => setNewMktEvent({ ...newMktEvent, category: e.target.value })}
                className="inp py-1.5 text-xs"
              >
                <option>Google Core Update</option>
                <option>Google Spam Update</option>
                <option>SERP Volatility</option>
                <option>AI Overview Shift</option>
                <option>Tracking / GA4 Issue</option>
              </select>
              <input
                placeholder="Event title..."
                value={newMktEvent.title}
                onChange={(e) => setNewMktEvent({ ...newMktEvent, title: e.target.value })}
                className="inp py-1.5 text-xs sm:col-span-2"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newMktEvent.title.trim()) return;
                  postBlueprintAction(
                    { action: "add_market_event", ...newMktEvent },
                    `Logged market intelligence event: ${newMktEvent.title}`
                  );
                  setNewMktEvent({ title: "", category: "Google Core Update", notes: "" });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={13} /> Log Market Event
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {data.ops.marketEvents.map((m) => (
                <div key={m.id} className="rounded-xl border border-paper-border bg-paper-soft/60 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-ink">
                      [{m.category}] {m.title}
                    </span>
                    <span className="font-mono text-[11px] text-ink-faint">{m.date}</span>
                  </div>
                  {m.notes && <p className="mt-1 text-ink-soft">{m.notes}</p>}
                </div>
              ))}
            </div>
          </div>

          {/* Steps 5–6: Evidence-Based Validation & Forecast Version History */}
          <div className="card p-5">
            <div className="kicker">Steps 5–6 // Evidence-Based Forecast Revision &amp; History</div>
            <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
              Preserve Prior Forecast Models, Contradictory Evidence &amp; Error %
            </h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-6">
              <input
                type="number"
                placeholder="Prev Forecast"
                value={newRev.previousProjectedTraffic}
                onChange={(e) => setNewRev({ ...newRev, previousProjectedTraffic: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <input
                type="number"
                placeholder="Revised Forecast"
                value={newRev.revisedProjectedTraffic}
                onChange={(e) => setNewRev({ ...newRev, revisedProjectedTraffic: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <input
                type="number"
                placeholder="Actual Observed"
                value={newRev.actualObservedTraffic}
                onChange={(e) => setNewRev({ ...newRev, actualObservedTraffic: e.target.value })}
                className="inp py-1.5 font-mono text-xs"
              />
              <input
                placeholder="Revision reason..."
                value={newRev.revisionReason}
                onChange={(e) => setNewRev({ ...newRev, revisionReason: e.target.value })}
                className="inp py-1.5 text-xs sm:col-span-2"
              />
              <button
                type="button"
                onClick={() => {
                  postBlueprintAction(
                    { action: "add_forecast_revision", clientId, ...newRev },
                    "Saved forecast revision version while preserving prior history."
                  );
                  setNewRev({ ...newRev, revisionReason: "", contradictoryEvidence: "" });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={13} /> Save Revision
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {data.ops.forecastRevisions
                .filter((r) => r.clientId === clientId)
                .map((r) => (
                  <div key={r.id} className="rounded-xl border border-paper-border p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-ink px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          {r.version}
                        </span>
                        <span className="font-mono text-ink-faint">{r.cadence}</span>
                        <strong>Confidence: {r.confidenceLevel}</strong>
                      </div>
                      <span className="font-mono text-[11px]">
                        Prev: {r.previousProjectedTraffic} → Revised: <strong>{r.revisedProjectedTraffic}</strong> · Actual:{" "}
                        {r.actualObservedTraffic ?? "Pending"} (Error:{" "}
                        {r.errorPct !== null ? `${r.errorPct}%` : "N/A"})
                      </span>
                    </div>
                    <p className="mt-2 text-ink">{r.revisionReason}</p>
                    {r.contradictoryEvidence.length > 0 && (
                      <p className="mt-1 font-mono text-[11px] text-amber-800">
                        Contradictory / Risk Factor: {r.contradictoryEvidence.join("; ")}
                      </p>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

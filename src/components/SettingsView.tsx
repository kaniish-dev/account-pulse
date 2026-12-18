"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  Activity,
  Check,
  Copy,
  Database,
  ExternalLink,
  FolderKanban,
  Globe,
  Hash,
  KeyRound,
  Mail,
  MessageSquare,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import type { AccountManager, Currency } from "@/lib/types";
import type { ScopeRole } from "@/lib/scopeMaster";
import type { AddOnConfig, AddOnKey, WorkspaceSettings } from "@/lib/settingsStore";
import type {
  ClientGaGscMapping,
  DiscoveredGa4Property,
  DiscoveredGscSite,
} from "@/lib/googleGaGsc";
import { NumericStepperField } from "./Tactile";
import { StatTile } from "./ui";
import { DriveWorkspaceSettingsCard } from "./DriveWorkspaceSettingsCard";

export interface GaGscSummaryState {
  serviceAccountConfigured: boolean;
  serviceAccountEmail: string | null;
  serviceAccountProjectId: string | null;
  oauthClientConfigured: boolean;
  oauthSignedIn: boolean;
  oauthEmail: string | null;
  mappings: Record<string, ClientGaGscMapping>;
}

export interface IntegrationsSummary {
  firebase: { configured: boolean; projectId: string | null; measurementId: string | null };
  supabase: { configured: boolean; url: string | null };
  dataforseo: { configured: boolean; login: string | null };
  serpapi: { configured: boolean };
  googleSheets?: { configured: boolean; defaultSheetId: string | null };
  radar37?: { configured: boolean; url: string };
  googleOAuth: { configured: boolean };
  llm: {
    configured: boolean;
    provider: string | null;
    providerId?: "gemini" | "anthropic" | "openai" | null;
    model?: string | null;
    source?: "env" | "settings" | "none";
  };
}

export interface DataCounts {
  clients: number;
  outcomes: number;
  catalogueActivities: number;
  scopeItems: number;
  geoObservations: number;
}

type ProbeKey = "supabase" | "dataforseo" | "serpapi" | "google_sheets" | "radar37" | "llm";

const ADD_ON_META: {
  key: AddOnKey;
  name: string;
  category: string;
  description: string;
  placeholder: string;
  icon: "teams" | "outlook" | "gmail" | "slack" | "basecamp" | "data";
}[] = [
  {
    key: "teams",
    name: "Microsoft Teams integration",
    category: "Messaging",
    description: "Route at-risk client alerts, scope overrun notices, and weekly pulse summaries to a Teams channel.",
    placeholder: "Teams webhook URL or channel name",
    icon: "teams",
  },
  {
    key: "outlook",
    name: "Outlook integration",
    category: "Email",
    description: "Connect an Outlook mailbox for client thread tracking and one-click rescue/wins draft handoff.",
    placeholder: "Mailbox email (e.g. am@company.com)",
    icon: "outlook",
  },
  {
    key: "gmail",
    name: "Gmail integration",
    category: "Email",
    description: "Connect Gmail to sync client review follow-ups and open drafted pitches directly in compose.",
    placeholder: "Gmail address (e.g. am@company.com)",
    icon: "gmail",
  },
  {
    key: "slack",
    name: "Slack integration",
    category: "Messaging",
    description: "Post instant Slack notifications when client health drops or repeated out-of-scope requests cross 3×.",
    placeholder: "Slack #channel or webhook URL",
    icon: "slack",
  },
  {
    key: "basecamp",
    name: "Basecamp integration",
    category: "Project Mgmt",
    description: "Sync Scope Master deliverables, due dates, and client approval statuses with Basecamp to-dos.",
    placeholder: "Basecamp account / project ID",
    icon: "basecamp",
  },
  {
    key: "google_sheets",
    name: "Google Sheets (Master SEP Live)",
    category: "SEP Sync",
    description: "Read-only live sync from client Master SEP Google Sheets instead of manual .xlsx uploads.",
    placeholder: "Google Sheet ID or shared spreadsheet URL",
    icon: "data",
  },
  {
    key: "radar37",
    name: "Radar 37 (GEO / AI Visibility)",
    category: "AI Search",
    description: "Sync AI Visibility %, prompt citations, brand mentions, and Share of Voice into client health & PPTX slides.",
    placeholder: "Radar 37 API workspace / project key",
    icon: "data",
  },
  {
    key: "ahrefs",
    name: "Ahrefs (DR & Referring Domains)",
    category: "Authority",
    description: "Supply verified DR, referring domains, and backlink velocity for Blueprint Section 9 independent projections.",
    placeholder: "Ahrefs API v3 token reference or project",
    icon: "data",
  },
  {
    key: "google_calendar",
    name: "Google / Outlook Calendar",
    category: "Governance",
    description: "Track client call cadence and meeting governance KPIs for the BGO/AM Coordination health pillar.",
    placeholder: "Calendar email or shared calendar ID",
    icon: "outlook",
  },
  {
    key: "google_keyword_planner",
    name: "Google Keyword Planner",
    category: "Keyword Research",
    description: "Fetch search volumes, CPC bids, and keyword ideas via DataForSEO Google Ads endpoints or native Google Ads Developer Token + Customer ID.",
    placeholder: "Customer ID (or DataForSEO Google Ads fallback)",
    icon: "data",
  },
];

function AddOnIcon({ kind }: { kind: "teams" | "outlook" | "gmail" | "slack" | "basecamp" | "data" }) {
  if (kind === "teams") return <MessageSquare size={16} />;
  if (kind === "outlook" || kind === "gmail") return <Mail size={16} />;
  if (kind === "slack") return <Hash size={16} />;
  if (kind === "data") return <Database size={16} />;
  return <FolderKanban size={16} />;
}

export function SettingsView({
  initialSettings,
  integrations,
  counts,
  managers,
  clients = [],
  initialGaGsc,
}: {
  initialSettings: WorkspaceSettings;
  integrations: IntegrationsSummary;
  counts: DataCounts;
  managers: AccountManager[];
  clients?: { id: string; name: string; gsc: string; ga4: string }[];
  initialGaGsc?: GaGscSummaryState;
}) {
  const [settings, setSettings] = useState<WorkspaceSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState("");
  const [error, setError] = useState("");
  const [probes, setProbes] = useState<
    Record<ProbeKey, { loading: boolean; ok?: boolean; message?: string }>
  >({
    supabase: { loading: false },
    dataforseo: { loading: false },
    serpapi: { loading: false },
    google_sheets: { loading: false },
    radar37: { loading: false },
    llm: { loading: false },
  });
  const [aiGov, setAiGov] = useState<{
    activeRole: string;
    canViewAiCosts: boolean;
    spend: { spentUsd: number; budgetUsd: number; pctUsed: number; budgetExhausted: boolean };
    fallbackEnabled: boolean;
    logs: {
      id: string;
      provider: string;
      model: string;
      operation: string;
      clientId: string;
      inputTokens: number;
      outputTokens: number;
      costUsd: number;
      cacheHit: boolean;
      fallbackUsed: boolean;
      timestamp: string;
    }[];
  } | null>(null);
  const [budgetInput, setBudgetInput] = useState("50");
  const [dfsLogin, setDfsLogin] = useState(integrations.dataforseo.login ?? "");
  const [dfsPassword, setDfsPassword] = useState("");
  const [savingDfs, setSavingDfs] = useState(false);
  const [radarToken, setRadarToken] = useState("");
  const [savingRadar, setSavingRadar] = useState(false);
  const [llmState, setLlmState] = useState(integrations.llm);
  const [aiProvider, setAiProvider] = useState<"gemini" | "openai" | "anthropic">(
    integrations.llm.providerId ?? "gemini"
  );
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiModel, setAiModel] = useState(integrations.llm.model ?? "");
  const [savingAiCreds, setSavingAiCreds] = useState(false);

  // GA4 & Search Console live integration state
  const [gaGsc, setGaGsc] = useState<GaGscSummaryState>(
    initialGaGsc ?? {
      serviceAccountConfigured: Boolean(integrations.googleSheets?.configured),
      serviceAccountEmail: null,
      serviceAccountProjectId: null,
      oauthClientConfigured: integrations.googleOAuth.configured,
      oauthSignedIn: false,
      oauthEmail: null,
      mappings: {},
    }
  );
  const [gaGscDiscovering, setGaGscDiscovering] = useState(false);
  const [discoveredSites, setDiscoveredSites] = useState<DiscoveredGscSite[]>([]);
  const [discoveredGa4, setDiscoveredGa4] = useState<DiscoveredGa4Property[]>([]);
  const [gaGscErrors, setGaGscErrors] = useState<string[]>([]);
  const [gaGscDrafts, setGaGscDrafts] = useState<Record<string, { gscSiteUrl: string; ga4PropertyId: string }>>(() => {
    const out: Record<string, { gscSiteUrl: string; ga4PropertyId: string }> = {};
    for (const c of clients) {
      const m = initialGaGsc?.mappings?.[c.id];
      out[c.id] = {
        gscSiteUrl: m?.gscSiteUrl ?? c.gsc ?? "",
        ga4PropertyId: m?.ga4PropertyId ?? (/^\d+$/.test(c.ga4) ? c.ga4 : ""),
      };
    }
    return out;
  });
  const [syncingClientKey, setSyncingClientKey] = useState<string | null>(null);
  const [oauthIdInput, setOauthIdInput] = useState("");
  const [oauthSecretInput, setOauthSecretInput] = useState("");
  const [savingOAuthCreds, setSavingOAuthCreds] = useState(false);
  const [copiedSaEmail, setCopiedSaEmail] = useState(false);

  async function discoverGaGsc() {
    setGaGscDiscovering(true);
    setGaGscErrors([]);
    setError("");
    try {
      const res = await fetch("/api/ga-gsc?discover=1");
      const j = await res.json();
      if (j.discovery) {
        setDiscoveredSites(j.discovery.gscSites ?? []);
        setDiscoveredGa4(j.discovery.ga4Properties ?? []);
        setGaGscErrors(j.discovery.errors ?? []);
      } else if (j.error) {
        setGaGscErrors([j.error]);
      }
    } catch (e) {
      setGaGscErrors([e instanceof Error ? e.message : "Discovery failed."]);
    } finally {
      setGaGscDiscovering(false);
    }
  }

  async function saveClientGaGsc(clientId: string) {
    const draft = gaGscDrafts[clientId] ?? { gscSiteUrl: "", ga4PropertyId: "" };
    setSyncingClientKey(`save:${clientId}`);
    setError("");
    try {
      const res = await fetch("/api/ga-gsc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_mapping",
          clientId,
          gscSiteUrl: draft.gscSiteUrl,
          ga4PropertyId: draft.ga4PropertyId,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Could not save mapping.");
      setGaGsc((prev) => ({ ...prev, mappings: j.mappings ?? prev.mappings }));
      setSavedToast(`Saved GA4/GSC mapping for ${clientId}`);
      setTimeout(() => setSavedToast(""), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save GA4/GSC mapping.");
    } finally {
      setSyncingClientKey(null);
    }
  }

  async function syncClientGaGscNow(clientId: string, cadence: "WOW" | "MOM") {
    const draft = gaGscDrafts[clientId] ?? { gscSiteUrl: "", ga4PropertyId: "" };
    setSyncingClientKey(`${cadence}:${clientId}`);
    setError("");
    setGaGscErrors([]);
    try {
      const res = await fetch("/api/ga-gsc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_client",
          clientId,
          cadence,
          gscSiteUrl: draft.gscSiteUrl,
          ga4PropertyId: draft.ga4PropertyId,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Sync failed.");
      setGaGsc((prev) => ({ ...prev, mappings: j.mappings ?? prev.mappings }));
      if (Array.isArray(j.warnings) && j.warnings.length > 0) setGaGscErrors(j.warnings);
      setSavedToast(
        `Synced live ${cadence} from GA4/GSC (${j.report?.kpis?.length ?? 0} KPIs, ${j.report?.queries?.length ?? 0} queries)`
      );
      setTimeout(() => setSavedToast(""), 4000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "GA4/GSC sync failed.");
    } finally {
      setSyncingClientKey(null);
    }
  }

  async function saveOAuthCreds() {
    if (!oauthIdInput.trim() || !oauthSecretInput.trim()) return;
    setSavingOAuthCreds(true);
    setError("");
    try {
      const res = await fetch("/api/ga-gsc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_oauth_creds",
          oauthClientId: oauthIdInput.trim(),
          oauthClientSecret: oauthSecretInput.trim(),
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to save OAuth client.");
      setGaGsc((prev) => ({ ...prev, oauthClientConfigured: true }));
      setOauthIdInput("");
      setOauthSecretInput("");
      setSavedToast("Google OAuth client saved — click Connect Google Account below.");
      setTimeout(() => setSavedToast(""), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save OAuth credentials.");
    } finally {
      setSavingOAuthCreds(false);
    }
  }

  async function disconnectGoogleOAuth() {
    await fetch("/api/ga-gsc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "disconnect_oauth" }),
    });
    setGaGsc((prev) => ({ ...prev, oauthSignedIn: false, oauthEmail: null }));
    setSavedToast("Google OAuth disconnected.");
    setTimeout(() => setSavedToast(""), 2500);
  }

  async function saveRadar37Token() {
    if (!radarToken.trim()) return;
    setSavingRadar(true);
    setError("");
    try {
      const res = await fetch("/api/radar37", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_config",
          url: integrations.radar37?.url || "https://app.aham37.com/mcp",
          token: radarToken.trim(),
        }),
      });
      const j = await res.json();
      setRadarToken("");
      setProbes((p) => ({
        ...p,
        radar37: { loading: false, ok: Boolean(j.ok), message: j.probe?.message },
      }));
      setSavedToast(j.ok ? "Radar37 MCP connected." : "Saved Radar37 token — see probe message.");
      setTimeout(() => setSavedToast(""), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save Radar37 MCP token.");
    } finally {
      setSavingRadar(false);
    }
  }

  async function saveDataForSeoCreds() {
    if (!dfsLogin.trim() || !dfsPassword.trim()) return;
    setSavingDfs(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataforseoCredentials: { login: dfsLogin.trim(), password: dfsPassword.trim() },
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Failed to update DataForSEO credentials.");
      setDfsPassword("");
      setSavedToast("DataForSEO credentials updated — testing connection…");
      setTimeout(() => setSavedToast(""), 3000);
      await runProbe("dataforseo");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save DataForSEO credentials.");
    } finally {
      setSavingDfs(false);
    }
  }

  async function saveAiCreds() {
    if (!aiApiKey.trim()) return;
    setSavingAiCreds(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiCredentials: {
            provider: aiProvider,
            apiKey: aiApiKey.trim(),
            model: aiModel.trim() || undefined,
          },
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Failed to save AI provider key.");
      if (j.integrations?.llm) setLlmState(j.integrations.llm);
      setAiApiKey("");
      setSavedToast("AI Engine key saved — testing live connection…");
      setTimeout(() => setSavedToast(""), 3000);
      await runProbe("llm");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save AI key.");
    } finally {
      setSavingAiCreds(false);
    }
  }

  useEffect(() => {
    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get("ga_gsc") === "connected") {
        setSavedToast("Google Account connected via OAuth — discovering accessible sites & GA4 properties…");
        discoverGaGsc();
        window.history.replaceState({}, "", "/settings");
      } else if (qs.get("ga_gsc_error")) {
        setError(`Google OAuth error: ${qs.get("ga_gsc_error")}`);
        window.history.replaceState({}, "", "/settings");
      }
    }

    fetch("/api/blueprint")
      .then((r) => r.json())
      .then((j) => {
        if (j?.monthlyAiSpend && j?.ops) {
          setAiGov({
            activeRole: j.ops.activeRole,
            canViewAiCosts: Boolean(j.permissions?.canViewAiCosts),
            spend: j.monthlyAiSpend,
            fallbackEnabled: Boolean(j.ops.aiFallbackEnabled),
            logs: j.ops.aiUsageLogs ?? [],
          });
          setBudgetInput(String(j.monthlyAiSpend.budgetUsd));
        }
      })
      .catch(() => {});
  }, []);

  async function saveAiBudget() {
    const res = await fetch("/api/blueprint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_ai_budget",
        budgetUsd: Number(budgetInput) || 0,
        fallbackEnabled: true,
      }),
    });
    const j = await res.json();
    if (res.ok && j?.monthlyAiSpend) {
      setAiGov({
        activeRole: j.ops.activeRole,
        canViewAiCosts: Boolean(j.permissions?.canViewAiCosts),
        spend: j.monthlyAiSpend,
        fallbackEnabled: Boolean(j.ops.aiFallbackEnabled),
        logs: j.ops.aiUsageLogs ?? [],
      });
      setSavedToast("AI budget cap updated");
      setTimeout(() => setSavedToast(""), 2500);
    }
  }

  async function persistSettings(next: WorkspaceSettings, toastMsg: string) {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to save settings.");
      setSettings(data.settings);
      setSavedToast(toastMsg);
      setTimeout(() => setSavedToast(""), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    await persistSettings(settings, "Settings saved");
  }

  function updateAddOn(key: AddOnKey, patch: Partial<AddOnConfig>, autoPersist = false) {
    const next: WorkspaceSettings = {
      ...settings,
      addOns: {
        ...settings.addOns,
        [key]: { ...settings.addOns[key], ...patch },
      },
    };
    setSettings(next);
    if (autoPersist) {
      void persistSettings(next, "Add-on updated");
    }
  }

  async function resetDefaults() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resetDefaults: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to reset.");
      setSettings(data.settings);
      setSavedToast("Defaults restored");
      setTimeout(() => setSavedToast(""), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset defaults.");
    } finally {
      setSaving(false);
    }
  }

  async function runProbe(key: ProbeKey) {
    setProbes((p) => ({ ...p, [key]: { loading: true } }));
    try {
      const res = await fetch(`/api/settings?probe=${key}`, { cache: "no-store" });
      const data = (await res.json()) as { ok: boolean; message: string };
      setProbes((p) => ({ ...p, [key]: { loading: false, ok: data.ok, message: data.message } }));
    } catch (err) {
      setProbes((p) => ({
        ...p,
        [key]: { loading: false, ok: false, message: err instanceof Error ? err.message : "Probe failed" },
      }));
    }
  }

  return (
    <div className="animate-fade-in space-y-7">
      {/* Workspace Data Snapshot */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label="Active clients" value={counts.clients} sub="Portfolio accounts" emphasis />
        <StatTile label="Scope activities" value={counts.catalogueActivities} sub="Master catalogue" />
        <StatTile label="Planned deliverables" value={counts.scopeItems} sub={`${counts.geoObservations} GEO logs`} />
        <StatTile label="Outcome log" value={counts.outcomes} sub="Recorded decisions" />
      </div>

      {error && (
        <div className="animate-pop-in rounded-xl border-[1.5px] border-ink bg-white px-4 py-3 text-sm font-medium text-ink shadow-tactile-xs">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Workspace Preferences Form */}
        <form onSubmit={save} className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card lg:col-span-3 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line pb-4">
            <div>
              <div className="kicker">01 // Workspace Preferences</div>
              <h3 className="mt-1 text-lg font-bold tracking-[-0.03em]">General &amp; defaults</h3>
            </div>
            {savedToast && (
              <span className="animate-pop-in inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1 font-mono text-[11px] font-semibold text-white">
                <Check size={12} /> {savedToast}
              </span>
            )}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Workspace name
              </label>
              <input
                value={settings.workspaceName}
                onChange={(e) => setSettings({ ...settings, workspaceName: e.target.value })}
                className="inp"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Default currency
              </label>
              <select
                value={settings.defaultCurrency}
                onChange={(e) => setSettings({ ...settings, defaultCurrency: e.target.value as Currency })}
                className="inp font-mono text-xs"
              >
                <option value="INR">INR (₹)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                AI draft tone
              </label>
              <select
                value={settings.aiDraftTone}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    aiDraftTone: e.target.value as WorkspaceSettings["aiDraftTone"],
                  })
                }
                className="inp text-xs"
              >
                <option value="concise">Concise (direct AM brief)</option>
                <option value="consultative">Consultative (collaborative)</option>
                <option value="executive">Executive (board-ready)</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Scope over-delivery alert threshold
              </label>
              <NumericStepperField
                value={settings.workloadAlertPct}
                onChange={(v) => setSettings({ ...settings, workloadAlertPct: Math.min(100, Math.max(50, v)) })}
                step={5}
                min={50}
                suffix="%"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Default Scope Master period
              </label>
              <input
                value={settings.defaultScopePeriod}
                onChange={(e) => setSettings({ ...settings, defaultScopePeriod: e.target.value })}
                placeholder="2026-12"
                className="inp font-mono text-xs"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Default Scope Master role
              </label>
              <select
                value={settings.defaultScopeRole}
                onChange={(e) => setSettings({ ...settings, defaultScopeRole: e.target.value as ScopeRole })}
                className="inp text-xs"
              >
                <option value="admin">Admin</option>
                <option value="team">Team</option>
                <option value="client">Client (Read-only)</option>
              </select>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-paper-line pt-4">
            <button type="button" onClick={resetDefaults} disabled={saving} className="btn-ghost px-3.5 py-2 text-xs">
              <RotateCcw size={14} /> Reset defaults
            </button>
            <button type="submit" disabled={saving} className="btn-primary px-4 py-2 text-xs">
              <Save size={14} /> {saving ? "Saving…" : "Save preferences"}
            </button>
          </div>
        </form>

        {/* Account Managers Roster */}
        <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card lg:col-span-2 sm:p-7">
          <div className="flex items-center gap-2 border-b border-paper-line pb-4">
            <Users size={16} />
            <div>
              <div className="kicker">02 // Capacity Roster</div>
              <h3 className="mt-0.5 text-lg font-bold tracking-[-0.03em]">Account managers</h3>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-faint">
            Account managers own client health, Scope Master delivery sign-off, and expansion pitches (balanced by deliverables, not hours).
          </p>
          <ul className="mt-4 divide-y divide-paper-line rounded-xl border border-paper-border bg-paper-soft/60">
            {managers.map((m) => (
              <li key={m.name} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="text-sm font-semibold text-ink">{m.name}</span>
                <span className="rounded-md border border-paper-border bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-muted">
                  Scope owner
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Connected Integrations & Live Probes */}
      <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-7">
        <div className="border-b border-paper-line pb-4">
          <div className="kicker">03 // Connected Stack</div>
          <h3 className="mt-1 text-lg font-bold tracking-[-0.03em]">Integrations &amp; API health</h3>
          <p className="mt-1 text-xs text-ink-faint">
            Server-side credentials are read from <code className="font-mono">.env</code> and never exposed to the browser. Run a live check below to verify external connectivity.
          </p>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {/* Firebase */}
          <IntegrationCard
            icon={<KeyRound size={16} />}
            name="Firebase Auth & Analytics"
            configured={integrations.firebase.configured}
            detail={
              integrations.firebase.configured
                ? `Project: ${integrations.firebase.projectId}${integrations.firebase.measurementId ? ` · ${integrations.firebase.measurementId}` : ""}`
                : "Running in dev fallback auth mode"
            }
          />

          {/* Supabase */}
          <IntegrationCard
            icon={<Database size={16} />}
            name="Supabase Database"
            configured={integrations.supabase.configured}
            detail={
              integrations.supabase.configured
                ? integrations.supabase.url ?? "Configured"
                : "Using local .data/clients.json fallback"
            }
            probe={probes.supabase}
            onProbe={() => runProbe("supabase")}
          />

          {/* DataForSEO */}
          <div className="space-y-2">
            <IntegrationCard
              icon={<Activity size={16} />}
              name="DataForSEO API"
              configured={integrations.dataforseo.configured}
              detail={
                integrations.dataforseo.configured
                  ? `Login: ${dfsLogin || integrations.dataforseo.login}`
                  : "Credentials not set in .env"
              }
              probe={probes.dataforseo}
              onProbe={() => runProbe("dataforseo")}
            />
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-xl border border-paper-border bg-paper-soft/40 p-2.5">
              <input
                value={dfsLogin}
                onChange={(e) => setDfsLogin(e.target.value)}
                placeholder="DataForSEO API login"
                className="inp py-1 font-mono text-[11px]"
              />
              <input
                type="password"
                value={dfsPassword}
                onChange={(e) => setDfsPassword(e.target.value)}
                placeholder="New API password"
                className="inp py-1 font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={savingDfs || !dfsLogin.trim() || !dfsPassword.trim()}
                onClick={saveDataForSeoCreds}
                className="btn-primary px-3 py-1 text-[11px] disabled:opacity-40"
              >
                {savingDfs ? "Saving…" : "Update & Test"}
              </button>
            </div>
          </div>

          {/* SerpApi */}
          <IntegrationCard
            icon={<Search size={16} />}
            name="SerpApi (Live Google SERP)"
            configured={integrations.serpapi.configured}
            detail={integrations.serpapi.configured ? "API key active (server-only)" : "SERPAPI_API_KEY not set"}
            probe={probes.serpapi}
            onProbe={() => runProbe("serpapi")}
          />

          {/* Google Sheets Service Account */}
          <IntegrationCard
            icon={<Sparkles size={16} />}
            name="Google Sheets Live Sync (Service Account)"
            configured={Boolean(integrations.googleSheets?.configured)}
            detail={
              integrations.googleSheets?.configured
                ? `Default Sheet: ${integrations.googleSheets.defaultSheetId ?? "Map per client in Reports"}`
                : "Set GOOGLE_SERVICE_ACCOUNT_FILE & GOOGLE_SHEET_ID in .env"
            }
            probe={probes.google_sheets}
            onProbe={() => runProbe("google_sheets")}
          />

          {/* Radar37 MCP */}
          <div className="space-y-2">
            <IntegrationCard
              icon={<Sparkles size={16} />}
              name="Radar 37 MCP (GEO / AI Visibility)"
              configured={Boolean(integrations.radar37?.configured)}
              detail={integrations.radar37?.url || "https://app.aham37.com/mcp"}
              probe={probes.radar37}
              onProbe={() => runProbe("radar37")}
            />
            <div className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-paper-border bg-paper-soft/40 p-2.5">
              <input
                type="password"
                value={radarToken}
                onChange={(e) => setRadarToken(e.target.value)}
                placeholder="Paste Radar37 Bearer token (OAuth: clerk.aham37.com)"
                className="inp py-1 font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={savingRadar || !radarToken.trim()}
                onClick={saveRadar37Token}
                className="btn-primary px-3 py-1 text-[11px] disabled:opacity-40"
              >
                {savingRadar ? "Testing…" : "Save & Test"}
              </button>
            </div>
          </div>

          {/* Google GA4 / Search Console */}
          <IntegrationCard
            icon={<Globe size={16} />}
            name="Google GA4 / Search Console"
            configured={gaGsc.serviceAccountConfigured || gaGsc.oauthSignedIn}
            detail={
              gaGsc.oauthSignedIn
                ? `OAuth signed in (${gaGsc.oauthEmail || "Google"})`
                : gaGsc.serviceAccountConfigured
                  ? `Service Account ready (${gaGsc.serviceAccountEmail ?? "configured"})`
                  : "Connect via Service Account or Google OAuth below"
            }
          />

          {/* AI Engine (Gemini / OpenAI / Anthropic) */}
          <div className="space-y-2">
            <IntegrationCard
              icon={<Sparkles size={16} />}
              name="AI Engine (Gemini / Claude / OpenAI)"
              configured={llmState.configured}
              detail={
                llmState.configured
                  ? `${llmState.provider}${llmState.model ? ` · ${llmState.model}` : ""} (${llmState.source ?? "env"})`
                  : "Using 0-token Pulse Brain fallback — add key below to unlock LLM synthesis"
              }
              probe={probes.llm}
              onProbe={() => runProbe("llm")}
            />
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-paper-border bg-paper-soft/40 p-2.5 sm:grid-cols-[120px_1fr_130px_auto]">
              <select
                value={aiProvider}
                onChange={(e) => {
                  const p = e.target.value as "gemini" | "openai" | "anthropic";
                  setAiProvider(p);
                  setAiModel(
                    p === "gemini"
                      ? "gemini-3.5-flash-lite"
                      : p === "anthropic"
                        ? "claude-3-5-haiku-latest"
                        : "gpt-4o-mini"
                  );
                }}
                className="inp py-1 text-[11px]"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
              </select>
              <input
                type="password"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder={`Paste ${aiProvider === "gemini" ? "Gemini" : aiProvider === "openai" ? "OpenAI" : "Anthropic"} API key`}
                className="inp py-1 font-mono text-[11px]"
              />
              <input
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="Model ID (optional)"
                className="inp py-1 font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={savingAiCreds || !aiApiKey.trim()}
                onClick={saveAiCreds}
                className="btn-primary px-3 py-1 text-[11px] disabled:opacity-40"
              >
                {savingAiCreds ? "Testing…" : "Save & Test"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 03B // Live Google Analytics 4 & Google Search Console Connector */}
      <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-paper-line pb-4">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-paper-border bg-paper-soft text-ink">
              <Globe size={16} />
            </span>
            <div>
              <div className="kicker">03B // Live Analytics &amp; Search</div>
              <h3 className="mt-0.5 text-lg font-bold tracking-[-0.03em]">
                Google Analytics 4 &amp; Search Console Connector
              </h3>
              <p className="mt-1 text-xs text-ink-faint">
                Connect read-only via your existing Google Service Account (no OAuth popup needed) or sign in with Google OAuth to sync live GSC clicks, queries, pages, and GA4 organic sessions directly into Reports &amp; PPTX.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={discoverGaGsc}
              disabled={gaGscDiscovering || (!gaGsc.serviceAccountConfigured && !gaGsc.oauthSignedIn)}
              className="btn-ghost px-3.5 py-2 text-xs disabled:opacity-40"
            >
              <RefreshCw size={13} className={clsx(gaGscDiscovering && "animate-spin")} />
              {gaGscDiscovering ? "Checking access…" : "Discover Sites & GA4 Properties"}
            </button>
            {gaGsc.oauthSignedIn ? (
              <button
                type="button"
                onClick={disconnectGoogleOAuth}
                className="btn-ghost px-3.5 py-2 text-xs text-[#DC2626]"
              >
                Disconnect OAuth ({gaGsc.oauthEmail ?? "Google"})
              </button>
            ) : (
              gaGsc.oauthClientConfigured && (
                <a
                  href="/api/google-auth/authorize"
                  className="btn-primary px-3.5 py-2 text-xs"
                >
                  Connect Google Account (OAuth) <ExternalLink size={12} />
                </a>
              )
            )}
          </div>
        </div>

        {/* Two Connection Paths */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {/* Path A: Existing Service Account */}
          <div className="rounded-xl border border-paper-border bg-paper-soft/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
                Method 1 · Service Account (Fastest)
              </span>
              <span
                className={clsx(
                  "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                  gaGsc.serviceAccountConfigured
                    ? "bg-[#DCFCE7] text-[#16A34A]"
                    : "bg-gray-100 text-[#6B7280]"
                )}
              >
                {gaGsc.serviceAccountConfigured ? "Key Ready" : "Missing Key"}
              </span>
            </div>
            {gaGsc.serviceAccountEmail && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-paper-border bg-white px-3 py-2">
                <span className="truncate font-mono text-[11px] text-ink">
                  {gaGsc.serviceAccountEmail}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(gaGsc.serviceAccountEmail || "");
                    setCopiedSaEmail(true);
                    setTimeout(() => setCopiedSaEmail(false), 1800);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-paper-border px-2 py-0.5 font-mono text-[10px] font-semibold hover:border-ink"
                >
                  {copiedSaEmail ? <Check size={11} /> : <Copy size={11} />}
                  {copiedSaEmail ? "Copied" : "Copy"}
                </button>
              </div>
            )}
            <ol className="mt-2.5 space-y-1 text-xs leading-relaxed text-ink-soft">
              <li>1. Enable <strong>Google Search Console API</strong>, <strong>Google Analytics Data API</strong>, and <strong>Google Analytics Admin API</strong> in GCP project <code className="font-mono text-[11px]">{gaGsc.serviceAccountProjectId ?? "gifted-proxy-517911-t3"}</code>.</li>
              <li>2. Add the email above as <strong>Restricted/Full user</strong> in GSC &amp; <strong>Viewer</strong> in GA4 Property Access Management.</li>
            </ol>
          </div>

          {/* Path B: Google OAuth Client */}
          <div className="rounded-xl border border-paper-border bg-paper-soft/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
                Method 2 · Google OAuth 2.0
              </span>
              <span
                className={clsx(
                  "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                  gaGsc.oauthSignedIn
                    ? "bg-[#DCFCE7] text-[#16A34A]"
                    : gaGsc.oauthClientConfigured
                      ? "bg-amber-100 text-amber-800"
                      : "bg-gray-100 text-[#6B7280]"
                )}
              >
                {gaGsc.oauthSignedIn
                  ? "Connected"
                  : gaGsc.oauthClientConfigured
                    ? "Ready to Sign In"
                    : "Not Set"}
              </span>
            </div>
            <p className="mt-2 text-xs text-ink-faint">
              Add Redirect URI <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink">/api/google-auth/callback</code> in Google Cloud OAuth Client, or paste Client ID &amp; Secret below:
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                value={oauthIdInput}
                onChange={(e) => setOauthIdInput(e.target.value)}
                placeholder="Google OAuth Client ID"
                className="inp py-1.5 font-mono text-[11px]"
              />
              <input
                type="password"
                value={oauthSecretInput}
                onChange={(e) => setOauthSecretInput(e.target.value)}
                placeholder="Google OAuth Client Secret"
                className="inp py-1.5 font-mono text-[11px]"
              />
              <button
                type="button"
                disabled={savingOAuthCreds || !oauthIdInput.trim() || !oauthSecretInput.trim()}
                onClick={saveOAuthCreds}
                className="btn-primary px-3 py-1.5 text-[11px] disabled:opacity-40"
              >
                {savingOAuthCreds ? "Saving…" : "Save OAuth"}
              </button>
            </div>
          </div>
        </div>

        {/* Discovery Results & Warnings */}
        {(discoveredSites.length > 0 || discoveredGa4.length > 0 || gaGscErrors.length > 0) && (
          <div className="mt-4 space-y-2 rounded-xl border border-paper-border bg-paper-soft p-3.5 text-xs">
            {discoveredSites.length > 0 && (
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-ink">
                  Accessible GSC Sites ({discoveredSites.length}):{" "}
                </span>
                <span className="font-mono text-[11px] text-ink-soft">
                  {discoveredSites.map((s) => s.siteUrl).join(" · ")}
                </span>
              </div>
            )}
            {discoveredGa4.length > 0 && (
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-ink">
                  Accessible GA4 Properties ({discoveredGa4.length}):{" "}
                </span>
                <span className="font-mono text-[11px] text-ink-soft">
                  {discoveredGa4.map((p) => `${p.displayName} (${p.propertyId})`).join(" · ")}
                </span>
              </div>
            )}
            {gaGscErrors.map((errText, idx) => (
              <div key={idx} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-mono text-[11px] text-amber-900">
                {errText}
              </div>
            ))}
          </div>
        )}

        {/* Per-Client GA4 / GSC Property Mapping & Live Sync Table */}
        {clients.length > 0 && (
          <div className="mt-5 overflow-x-auto rounded-xl border border-paper-border">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-paper-line bg-paper-soft font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                  <th className="px-4 py-2.5">Client</th>
                  <th className="px-3 py-2.5">GSC Site URL (https:// or sc-domain:)</th>
                  <th className="px-3 py-2.5">GA4 Numeric Property ID</th>
                  <th className="px-3 py-2.5">Last Sync</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-line">
                {clients.map((c) => {
                  const draft = gaGscDrafts[c.id] ?? { gscSiteUrl: c.gsc ?? "", ga4PropertyId: "" };
                  const mapped = gaGsc.mappings[c.id];
                  return (
                    <tr key={c.id} className="hover:bg-paper-soft/40">
                      <td className="px-4 py-3 font-semibold text-ink">{c.name}</td>
                      <td className="px-3 py-2.5">
                        <input
                          list={`gsc-sites-${c.id}`}
                          value={draft.gscSiteUrl}
                          onChange={(e) =>
                            setGaGscDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, gscSiteUrl: e.target.value },
                            }))
                          }
                          placeholder="https://example.com/ or sc-domain:example.com"
                          className="inp py-1.5 font-mono text-[11px]"
                        />
                        {discoveredSites.length > 0 && (
                          <datalist id={`gsc-sites-${c.id}`}>
                            {discoveredSites.map((s) => (
                              <option key={s.siteUrl} value={s.siteUrl} />
                            ))}
                          </datalist>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          list={`ga4-props-${c.id}`}
                          value={draft.ga4PropertyId}
                          onChange={(e) =>
                            setGaGscDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, ga4PropertyId: e.target.value },
                            }))
                          }
                          placeholder="e.g. 345678901"
                          className="inp py-1.5 font-mono text-[11px]"
                        />
                        {discoveredGa4.length > 0 && (
                          <datalist id={`ga4-props-${c.id}`}>
                            {discoveredGa4.map((p) => (
                              <option key={p.propertyId} value={p.propertyId}>
                                {p.displayName} ({p.accountName})
                              </option>
                            ))}
                          </datalist>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[10px] text-ink-faint">
                        {mapped?.lastSyncedAt ? (
                          <div>
                            <div className="font-semibold text-[#16A34A]">{mapped.lastSyncedAt.slice(0, 10)}</div>
                            <div className="max-w-[170px] truncate" title={mapped.lastSyncSummary}>
                              {mapped.lastSyncSummary}
                            </div>
                          </div>
                        ) : (
                          "Not synced yet"
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => saveClientGaGsc(c.id)}
                            disabled={syncingClientKey === `save:${c.id}`}
                            className="btn-ghost px-2.5 py-1 text-[11px]"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => syncClientGaGscNow(c.id, "WOW")}
                            disabled={Boolean(syncingClientKey)}
                            className="btn-primary px-2.5 py-1 text-[11px] disabled:opacity-40"
                          >
                            {syncingClientKey === `WOW:${c.id}` ? "Syncing…" : "Sync WOW"}
                          </button>
                          <button
                            type="button"
                            onClick={() => syncClientGaGscNow(c.id, "MOM")}
                            disabled={Boolean(syncingClientKey)}
                            className="btn-ghost px-2.5 py-1 text-[11px] disabled:opacity-40"
                          >
                            {syncingClientKey === `MOM:${c.id}` ? "Syncing…" : "Sync MOM"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Google Drive Workspace Scoping & SEP Template */}
      <DriveWorkspaceSettingsCard />

      {/* Add-ons: Teams, Outlook, Gmail, Slack, Basecamp */}
      <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-line pb-4">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-paper-border bg-paper-soft text-ink">
              <Puzzle size={16} />
            </span>
            <div>
              <div className="kicker">04 // Add-ons</div>
              <h3 className="mt-0.5 text-lg font-bold tracking-[-0.03em]">Workflow &amp; communication add-ons</h3>
              <p className="mt-1 text-xs text-ink-faint">
                Enable and configure optional delivery, email, and team alert integrations. Connecting records your destination target until live OAuth/webhook dispatch is authorised.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => persistSettings(settings, "Add-ons saved")}
            disabled={saving}
            className="btn-primary px-4 py-2 text-xs"
          >
            <Save size={14} /> {saving ? "Saving…" : "Save add-ons"}
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {ADD_ON_META.map((addon) => {
            const cfg = settings.addOns[addon.key];
            return (
              <div
                key={addon.key}
                className={clsx(
                  "rounded-xl border p-4 transition-all duration-200 ease-spring",
                  cfg.enabled
                    ? "border-[1.5px] border-ink bg-white shadow-tactile-xs"
                    : "border-paper-border bg-paper-soft/60 hover:border-ink/40"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span
                      className={clsx(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        cfg.enabled
                          ? "border-ink bg-ink text-white"
                          : "border-paper-border bg-white text-ink"
                      )}
                    >
                      <AddOnIcon kind={addon.icon} />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink">{addon.name}</span>
                        <span className="rounded-md border border-paper-border bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-faint">
                          {addon.category}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-ink-faint">{addon.description}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={cfg.enabled}
                    onClick={() => updateAddOn(addon.key, { enabled: !cfg.enabled }, true)}
                    className={clsx(
                      "shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] font-bold transition-all",
                      cfg.enabled
                        ? "border border-[#16A34A]/25 bg-[#DCFCE7] text-[#16A34A]"
                        : "border border-gray-200 bg-gray-100 text-[#6B7280] hover:border-ink hover:text-ink"
                    )}
                  >
                    {cfg.enabled ? "Enabled" : "Off"}
                  </button>
                </div>

                <div className="mt-3 grid gap-2 border-t border-paper-line pt-3 sm:grid-cols-[1.4fr_1fr]">
                  <input
                    value={cfg.target}
                    onChange={(e) => updateAddOn(addon.key, { target: e.target.value })}
                    placeholder={addon.placeholder}
                    className="inp py-1.5 font-mono text-xs"
                  />
                  <select
                    value={cfg.notifyOn}
                    onChange={(e) =>
                      updateAddOn(addon.key, {
                        notifyOn: e.target.value as AddOnConfig["notifyOn"],
                      })
                    }
                    className="inp py-1.5 text-xs"
                  >
                    <option value="all">All alerts &amp; drafts</option>
                    <option value="risk-only">At-risk &amp; over-plan only</option>
                    <option value="weekly-digest">Weekly digest</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 05 // AI Usage & Token Cost Governance */}
      {aiGov && (
        <div className="rounded-2xl border border-[#E2E2E2] bg-white p-6 shadow-card sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-line pb-4">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg border border-paper-border bg-paper-soft text-ink">
                <Sparkles size={16} />
              </span>
              <div>
                <div className="kicker">05 // AI Cost Governance</div>
                <h3 className="mt-0.5 text-lg font-bold tracking-[-0.03em]">
                  AI Usage, Token Spend &amp; Budget Fallback
                </h3>
                <p className="mt-1 text-xs text-ink-faint">
                  Logs every AI call by provider, model, operation, and client. Automatically falls back to deterministic templates if budget is exhausted.
                </p>
              </div>
            </div>
            {aiGov.canViewAiCosts && (
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-ink-faint">Monthly cap ($):</span>
                <input
                  type="number"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="inp w-20 py-1 font-mono text-xs"
                />
                <button type="button" onClick={saveAiBudget} className="btn-primary px-3 py-1.5 text-xs">
                  Save cap
                </button>
              </div>
            )}
          </div>

          {!aiGov.canViewAiCosts ? (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 font-mono text-xs text-amber-900">
              AI cost ledger restricted for active role (`{aiGov.activeRole}`). Switch to `Management / Manager` or `Super Administrator` in Team Ops to view token spend details.
            </div>
          ) : (
            <>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-ink-faint">Month-to-Date Spend</div>
                  <div className="mt-1 font-mono text-xl font-bold tnum">${aiGov.spend.spentUsd.toFixed(4)}</div>
                </div>
                <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-ink-faint">Configured Monthly Cap</div>
                  <div className="mt-1 font-mono text-xl font-bold tnum">
                    ${aiGov.spend.budgetUsd} ({aiGov.spend.pctUsed}%)
                  </div>
                </div>
                <div className="rounded-xl border border-paper-border bg-paper-soft/70 p-3.5">
                  <div className="font-mono text-[10px] uppercase text-ink-faint">Cap Exhaustion Mode</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-ink">
                    {aiGov.fallbackEnabled ? "Deterministic Fallback Active" : "Blocked"}
                  </div>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                      <th className="py-2 pr-3">Operation</th>
                      <th className="py-2 pr-3">Provider / Model</th>
                      <th className="py-2 pr-3">Client</th>
                      <th className="py-2 pr-3 text-right tnum">Tokens (In/Out)</th>
                      <th className="py-2 text-right tnum">Est. Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-line">
                    {aiGov.logs.slice(0, 8).map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 font-medium">
                          {l.operation}
                          {l.fallbackUsed && (
                            <span className="ml-1.5 rounded bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] text-ink-faint">
                              fallback
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-3 font-mono text-ink-faint">
                          {l.provider} · {l.model}
                        </td>
                        <td className="py-2 pr-3 font-mono text-ink-faint">{l.clientId}</td>
                        <td className="py-2 pr-3 text-right font-mono tnum">
                          {l.inputTokens} / {l.outputTokens}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold tnum">
                          ${l.costUsd.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function IntegrationCard({
  icon,
  name,
  configured,
  detail,
  probe,
  onProbe,
}: {
  icon: React.ReactNode;
  name: string;
  configured: boolean;
  detail: string;
  probe?: { loading: boolean; ok?: boolean; message?: string };
  onProbe?: () => void;
}) {
  return (
    <div className="rounded-xl border border-paper-border bg-paper-soft/60 p-4 transition-all hover:border-ink/40">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-paper-border bg-white text-ink">
            {icon}
          </span>
          <div>
            <div className="text-sm font-bold text-ink">{name}</div>
            <div className="font-mono text-[11px] text-ink-faint">{detail}</div>
          </div>
        </div>
        <span
          className={clsx(
            "shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold",
            configured
              ? "border border-[#16A34A]/20 bg-[#DCFCE7] text-[#16A34A]"
              : "border border-gray-200 bg-gray-100 text-[#6B7280]"
          )}
        >
          {configured ? "Configured" : "Fallback"}
        </span>
      </div>

      {onProbe && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-paper-line pt-3">
          <button
            type="button"
            onClick={onProbe}
            disabled={!configured || probe?.loading}
            className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40"
          >
            <RefreshCw size={12} className={clsx(probe?.loading && "animate-spin")} />
            {probe?.loading ? "Testing…" : "Test connection"}
          </button>
          {probe?.message && (
            <span
              className={clsx(
                "font-mono text-[11px] font-medium",
                probe.ok ? "text-[#16A34A]" : "text-[#DC2626]"
              )}
            >
              {probe.message}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

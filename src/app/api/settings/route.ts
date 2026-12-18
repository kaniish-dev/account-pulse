import { NextResponse } from "next/server";
import {
  readSettings,
  writeSettings,
  DEFAULT_SETTINGS,
  type AddOnKey,
  type WorkspaceSettings,
} from "@/lib/settingsStore";
import { getClients, getOutcomes } from "@/lib/store";
import { readScopeStore } from "@/lib/scopeStore";
import { getSupabaseAdmin, supabaseConfigured } from "@/lib/supabase";
import {
  dataforseoConfigured,
  getActiveDataForSeoLogin,
  getAppendixApi,
  getDataForSeoFetch,
  saveDataForSeoOverride,
} from "@/lib/dataforseo";
import { getSerpApiAccount, serpApiConfigured } from "@/lib/serpapi";
import {
  fetchGoogleSheetMetadata,
  getGoogleSheetsIntegrationSummary,
} from "@/lib/googleSheetsLive";
import { probeRadar37Mcp } from "@/lib/radar37Mcp";
import {
  clearAiConfig,
  getAiConfigStatus,
  probeAiProvider,
  saveAiConfig,
  type AiProvider,
} from "@/lib/aiEngine";

export const dynamic = "force-dynamic";

function getIntegrationStatus() {
  const firebaseProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || null;
  const firebaseEnabled = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() &&
      firebaseProject &&
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim()
  );

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim() || null;
  const aiStatus = getAiConfigStatus();
  const googleOAuthConfigured = Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() && process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()
  );
  const googleSheetsConfigured = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_FILE?.trim());

  return {
    firebase: {
      configured: firebaseEnabled,
      projectId: firebaseProject,
      measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim() || null,
    },
    supabase: {
      configured: supabaseConfigured,
      url: supabaseUrl,
    },
    dataforseo: {
      configured: dataforseoConfigured,
      login: getActiveDataForSeoLogin(),
    },
    serpapi: {
      configured: serpApiConfigured,
    },
    googleSheets: {
      configured: googleSheetsConfigured,
      defaultSheetId: process.env.GOOGLE_SHEET_ID?.trim() || null,
    },
    radar37: {
      configured: Boolean(process.env.RADAR37_MCP_URL?.trim()),
      url: process.env.RADAR37_MCP_URL?.trim() || "https://app.aham37.com/mcp",
    },
    googleOAuth: {
      configured: googleOAuthConfigured,
    },
    llm: {
      configured: aiStatus.configured,
      provider: aiStatus.providerLabel,
      providerId: aiStatus.provider,
      model: aiStatus.model,
      source: aiStatus.source,
    },
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const probe = searchParams.get("probe");

  if (probe === "supabase") {
    if (!supabaseConfigured) {
      return NextResponse.json({ ok: false, message: "Supabase env vars are not set." });
    }
    const sb = getSupabaseAdmin();
    if (!sb) return NextResponse.json({ ok: false, message: "Could not create Supabase admin client." });
    const [clientsRes, outcomesRes] = await Promise.all([
      sb.from("ap_clients").select("id", { count: "exact", head: true }),
      sb.from("ap_outcomes").select("id", { count: "exact", head: true }),
    ]);
    if (clientsRes.error || outcomesRes.error) {
      return NextResponse.json({
        ok: false,
        tablesReady: false,
        message: clientsRes.error?.message || outcomesRes.error?.message || "Tables not found.",
      });
    }
    return NextResponse.json({
      ok: true,
      tablesReady: true,
      message: `Connected · ap_clients (${clientsRes.count ?? 0}), ap_outcomes (${outcomesRes.count ?? 0})`,
    });
  }

  if (probe === "dataforseo") {
    const api = getAppendixApi();
    const dfsFetch = getDataForSeoFetch();
    if (!api || !dfsFetch) {
      return NextResponse.json({ ok: false, message: "DataForSEO credentials not set." });
    }
    try {
      const [res, kwTest] = await Promise.all([
        api.userData(),
        dfsFetch("https://api.dataforseo.com/v3/keywords_data/google_ads/status"),
      ]);
      const user = res?.tasks?.[0]?.result?.[0];
      const kwJson = (await kwTest.json().catch(() => null)) as {
        status_code?: number;
        status_message?: string;
      } | null;
      const kwReady = kwTest.ok && kwJson?.status_code === 20000;
      const login = getActiveDataForSeoLogin() || "?";
      return NextResponse.json({
        ok: Boolean(res?.status_code === 20000 && kwReady),
        message: kwReady
          ? `Verified (${login}) · Balance $${user?.money?.balance ?? 0} · Google Ads Keywords Live Ready`
          : `Login ${login} (${user?.money?.balance ?? 0}$ bal) — Keywords API returned ${kwJson?.status_code ?? kwTest.status}: ${kwJson?.status_message ?? "Verification pending"}`,
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        message: err instanceof Error ? err.message : "DataForSEO probe failed.",
      });
    }
  }

  if (probe === "serpapi") {
    if (!serpApiConfigured) return NextResponse.json({ ok: false, message: "SerpApi key not set." });
    try {
      const acc = await getSerpApiAccount();
      return NextResponse.json({
        ok: Boolean(acc),
        message: acc
          ? `${acc.plan} · ${acc.totalSearchesLeft}/${acc.searchesPerMonth} searches left (${acc.status})`
          : "No account details returned.",
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        message: err instanceof Error ? err.message : "SerpApi probe failed.",
      });
    }
  }

  if (probe === "google_sheets") {
    const summary = await getGoogleSheetsIntegrationSummary();
    if (!summary.configured) {
      return NextResponse.json({
        ok: false,
        message: "GOOGLE_SERVICE_ACCOUNT_FILE is not set or could not be parsed.",
      });
    }
    if (!summary.defaultSheetId) {
      return NextResponse.json({
        ok: true,
        message: `Service account ready (${summary.serviceAccountEmail}) — set GOOGLE_SHEET_ID or map sheets in Reports.`,
      });
    }
    try {
      const meta = await fetchGoogleSheetMetadata(summary.defaultSheetId);
      return NextResponse.json({
        ok: true,
        message: `Connected (${summary.serviceAccountEmail}) · "${meta.title}" (${meta.tabs.length} tabs)`,
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        message: err instanceof Error ? err.message : "Google Sheets probe failed.",
      });
    }
  }

  if (probe === "radar37") {
    const res = await probeRadar37Mcp();
    return NextResponse.json({
      ok: res.ok,
      message: res.message,
      requiresAuth: res.requiresAuth,
      oauthIssuer: res.oauthIssuer,
    });
  }

  if (probe === "llm") {
    const res = await probeAiProvider();
    return NextResponse.json(res);
  }

  const [settings, clients, outcomes, scope] = await Promise.all([
    readSettings(),
    getClients(),
    getOutcomes(),
    readScopeStore(),
  ]);

  return NextResponse.json({
    settings,
    integrations: getIntegrationStatus(),
    counts: {
      clients: clients.length,
      outcomes: outcomes.length,
      catalogueActivities: scope.catalogue.length,
      scopeItems: scope.items.length,
      geoObservations: scope.geoVisibility.length,
    },
  });
}

export async function POST(req: Request) {
  let body: Partial<WorkspaceSettings> & {
    resetDefaults?: boolean;
    dataforseoCredentials?: { login?: string; password?: string };
    aiCredentials?: { provider?: AiProvider; apiKey?: string; model?: string };
    clearAiCredentials?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.clearAiCredentials) {
    clearAiConfig();
    return NextResponse.json({
      ok: true,
      integrations: getIntegrationStatus(),
    });
  }

  if (body.aiCredentials) {
    const provider = body.aiCredentials.provider;
    const apiKey = String(body.aiCredentials.apiKey || "").trim();
    const model = body.aiCredentials.model ? String(body.aiCredentials.model).trim() : undefined;
    if (provider !== "gemini" && provider !== "anthropic" && provider !== "openai") {
      return NextResponse.json({ error: "Choose provider: gemini, openai, or anthropic." }, { status: 400 });
    }
    if (!apiKey) {
      return NextResponse.json({ error: "Please paste an API key." }, { status: 400 });
    }
    saveAiConfig(provider, apiKey, model);
    return NextResponse.json({
      ok: true,
      integrations: getIntegrationStatus(),
    });
  }

  if (body.dataforseoCredentials) {
    const login = String(body.dataforseoCredentials.login || "").trim();
    const password = String(body.dataforseoCredentials.password || "").trim();
    if (!login || !password) {
      return NextResponse.json(
        { error: "Both DataForSEO API login and password are required." },
        { status: 400 }
      );
    }
    saveDataForSeoOverride(login, password);
    return NextResponse.json({
      ok: true,
      integrations: getIntegrationStatus(),
    });
  }

  if (body.resetDefaults) {
    const saved = await writeSettings(DEFAULT_SETTINGS);
    return NextResponse.json({ settings: saved });
  }

  const current = await readSettings();
  const blended = body.blendedHourlyRate !== undefined ? Number(body.blendedHourlyRate) : current.blendedHourlyRate;
  const alertPct = body.workloadAlertPct !== undefined ? Number(body.workloadAlertPct) : current.workloadAlertPct;

  if (!Number.isFinite(blended) || blended <= 0) {
    return NextResponse.json({ error: "Blended hourly rate must be greater than 0." }, { status: 400 });
  }
  if (!Number.isFinite(alertPct) || alertPct < 50 || alertPct > 100) {
    return NextResponse.json({ error: "Workload early-alert threshold must be between 50% and 100%." }, { status: 400 });
  }

  const nextAddOns = { ...current.addOns };
  if (body.addOns && typeof body.addOns === "object") {
    for (const key of Object.keys(DEFAULT_SETTINGS.addOns) as AddOnKey[]) {
      const incoming = body.addOns[key];
      if (!incoming) continue;
      nextAddOns[key] = {
        enabled: typeof incoming.enabled === "boolean" ? incoming.enabled : current.addOns[key].enabled,
        target: typeof incoming.target === "string" ? incoming.target.trim() : current.addOns[key].target,
        notifyOn:
          incoming.notifyOn === "all" ||
          incoming.notifyOn === "risk-only" ||
          incoming.notifyOn === "weekly-digest"
            ? incoming.notifyOn
            : current.addOns[key].notifyOn,
      };
    }
  }

  const updated: WorkspaceSettings = {
    workspaceName: body.workspaceName?.trim() || current.workspaceName,
    defaultCurrency: body.defaultCurrency === "INR" ? "INR" : body.defaultCurrency === "USD" ? "USD" : current.defaultCurrency,
    blendedHourlyRate: Math.round(blended),
    workloadAlertPct: Math.round(alertPct),
    defaultScopePeriod: body.defaultScopePeriod?.trim() || current.defaultScopePeriod,
    defaultScopeRole:
      body.defaultScopeRole === "team" || body.defaultScopeRole === "client" || body.defaultScopeRole === "admin"
        ? body.defaultScopeRole
        : current.defaultScopeRole,
    aiDraftTone:
      body.aiDraftTone === "consultative" || body.aiDraftTone === "executive" || body.aiDraftTone === "concise"
        ? body.aiDraftTone
        : current.aiDraftTone,
    addOns: nextAddOns,
  };

  const saved = await writeSettings(updated);
  return NextResponse.json({ settings: saved });
}

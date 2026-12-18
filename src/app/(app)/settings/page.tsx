import { cookies } from "next/headers";
import { getClients, getManagers, getOutcomes } from "@/lib/store";
import { readSettings } from "@/lib/settingsStore";
import { readScopeStore } from "@/lib/scopeStore";
import { getGaGscIntegrationSummary, OAUTH_COOKIE_NAME } from "@/lib/googleGaGsc";
import { dataforseoConfigured } from "@/lib/dataforseo";
import { serpApiConfigured } from "@/lib/serpapi";
import { supabaseConfigured } from "@/lib/supabase";
import { getAiConfigStatus } from "@/lib/aiEngine";
import { PageHeader } from "@/components/PageHeader";
import { SettingsView, type IntegrationsSummary } from "@/components/SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const oauthCookie = cookies().get(OAUTH_COOKIE_NAME)?.value ?? null;
  const [settings, clients, managers, outcomes, scope, gaGsc] = await Promise.all([
    readSettings(),
    getClients(),
    getManagers(),
    getOutcomes(),
    readScopeStore(),
    getGaGscIntegrationSummary(oauthCookie),
  ]);

  const firebaseProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || null;
  const aiStatus = getAiConfigStatus();

  const integrations: IntegrationsSummary = {
    firebase: {
      configured: Boolean(
        process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() &&
          process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() &&
          firebaseProject &&
          process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim()
      ),
      projectId: firebaseProject,
      measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim() || null,
    },
    supabase: {
      configured: supabaseConfigured,
      url: (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim() || null,
    },
    dataforseo: {
      configured: dataforseoConfigured,
      login: process.env.DATAFORSEO_LOGIN?.trim() || null,
    },
    serpapi: {
      configured: serpApiConfigured,
    },
    googleSheets: {
      configured: Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_FILE?.trim()),
      defaultSheetId: process.env.GOOGLE_SHEET_ID?.trim() || null,
    },
    radar37: {
      configured: Boolean(process.env.RADAR37_MCP_URL?.trim()),
      url: process.env.RADAR37_MCP_URL?.trim() || "https://app.aham37.com/mcp",
    },
    googleOAuth: {
      configured: gaGsc.oauthClientConfigured,
    },
    llm: {
      configured: aiStatus.configured,
      provider: aiStatus.providerLabel,
      providerId: aiStatus.provider,
      model: aiStatus.model,
      source: aiStatus.source,
    },
  };

  return (
    <div>
      <PageHeader
        kicker="Workspace Settings"
        title="Settings & integrations"
        description="Manage workspace defaults, review account manager capacity, and verify live connections across Firebase, Supabase, DataForSEO, and SerpApi."
      />
      <SettingsView
        initialSettings={settings}
        integrations={integrations}
        counts={{
          clients: clients.length,
          outcomes: outcomes.length,
          catalogueActivities: scope.catalogue.length,
          scopeItems: scope.items.length,
          geoObservations: scope.geoVisibility.length,
        }}
        managers={managers}
        clients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          gsc: c.dataSources?.gsc ?? "",
          ga4: c.dataSources?.ga4 ?? "",
        }))}
        initialGaGsc={gaGsc}
      />
    </div>
  );
}

/**
 * Live Read-Only Google Search Console (GSC) & Google Analytics 4 (GA4) Connector
 *
 * Supports TWO authentication methods seamlessly:
 * 1. Google OAuth 2.0 (per-user sign-in with webmasters.readonly + analytics.readonly)
 * 2. Service Account JWT (zero-popup access using GOOGLE_SERVICE_ACCOUNT_FILE once the
 *    service account email is granted Viewer access in GSC & GA4 Property Settings)
 *
 * Read-only only — NEVER writes back to client GA4 or GSC properties.
 */
import fs from "fs/promises";
import { DATA_DIR, dataFilePath } from "./runtimeData";
import { getGoogleAccessToken, loadServiceAccountCredentials } from "./googleSheetsLive";
import { summarizeWowMomReport, type ComparisonCadence, type WowMomReport } from "./wowMom";

export const GA_GSC_SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
].join(" ");

export const OAUTH_FULL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive",
].join(" ");

export const OAUTH_COOKIE_NAME = "ap_google_oauth";

export interface ClientGaGscMapping {
  clientId: string;
  gscSiteUrl: string;
  ga4PropertyId: string;
  lastSyncedAt?: string;
  lastSyncSummary?: string;
}

export interface GoogleOAuthTokenData {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
  email?: string;
}

export interface GaGscConfigStore {
  mappings: Record<string, ClientGaGscMapping>;
  oauthClientIdOverride?: string;
  oauthClientSecretOverride?: string;
}

export interface DiscoveredGscSite {
  siteUrl: string;
  permissionLevel: string;
}

export interface DiscoveredGa4Property {
  propertyId: string;
  displayName: string;
  accountName: string;
}

const CONFIG_PATH = dataFilePath("google-ga-gsc-config.json");
const TOKEN_PATH = dataFilePath("google-oauth-tokens.json");

export async function readGaGscConfig(): Promise<GaGscConfigStore> {
  try {
    const raw = await fs.readFile(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<GaGscConfigStore>;
    return {
      mappings: parsed.mappings ?? {},
      oauthClientIdOverride: parsed.oauthClientIdOverride,
      oauthClientSecretOverride: parsed.oauthClientSecretOverride,
    };
  } catch {
    return { mappings: {} };
  }
}

export async function writeGaGscConfig(next: GaGscConfigStore): Promise<GaGscConfigStore> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export async function readOAuthTokens(cookieRaw?: string | null): Promise<GoogleOAuthTokenData | null> {
  if (cookieRaw) {
    try {
      const decoded = JSON.parse(Buffer.from(cookieRaw, "base64url").toString("utf8")) as GoogleOAuthTokenData;
      if (decoded?.accessToken || decoded?.refreshToken) return decoded;
    } catch {}
  }
  try {
    const raw = await fs.readFile(TOKEN_PATH, "utf8");
    const parsed = JSON.parse(raw) as GoogleOAuthTokenData;
    if (parsed?.accessToken || parsed?.refreshToken) return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function writeOAuthTokens(tokens: GoogleOAuthTokenData | null): Promise<void> {
  if (!tokens) {
    try {
      await fs.unlink(TOKEN_PATH);
    } catch {}
    return;
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(TOKEN_PATH, JSON.stringify(tokens, null, 2), "utf8");
}

export async function getOAuthClientCredentials(): Promise<{
  clientId: string | null;
  clientSecret: string | null;
}> {
  const envId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const envSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (envId && envSecret) return { clientId: envId, clientSecret: envSecret };
  const cfg = await readGaGscConfig();
  return {
    clientId: cfg.oauthClientIdOverride?.trim() || envId || null,
    clientSecret: cfg.oauthClientSecretOverride?.trim() || envSecret || null,
  };
}

async function refreshOAuthAccessToken(
  tokens: GoogleOAuthTokenData
): Promise<GoogleOAuthTokenData | null> {
  if (!tokens.refreshToken) return null;
  const { clientId, clientSecret } = await getOAuthClientCredentials();
  if (!clientId || !clientSecret) return null;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;

  const updated: GoogleOAuthTokenData = {
    ...tokens,
    accessToken: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in ?? 3500) * 1000,
  };
  await writeOAuthTokens(updated).catch(() => {});
  return updated;
}

export async function resolveGoogleApiToken(
  cookieRaw?: string | null,
  preferredMode?: "oauth" | "service_account",
  serviceAccountScope: string = GA_GSC_SCOPES
): Promise<{
  token: string;
  authMode: "oauth" | "service_account";
  identity: string;
}> {
  if (preferredMode !== "service_account") {
    let oauth = await readOAuthTokens(cookieRaw);
    if (oauth) {
      if (Date.now() > oauth.expiresAtMs - 60_000) {
        const refreshed = await refreshOAuthAccessToken(oauth);
        if (refreshed) oauth = refreshed;
      }
      if (oauth.accessToken && Date.now() < oauth.expiresAtMs) {
        return {
          token: oauth.accessToken,
          authMode: "oauth",
          identity: oauth.email || "Google OAuth User",
        };
      }
    }
  }

  const sa = await getGoogleAccessToken(serviceAccountScope);
  return {
    token: sa.token,
    authMode: "service_account",
    identity: sa.clientEmail,
  };
}

export async function getGaGscIntegrationSummary(cookieRaw?: string | null) {
  const [sa, oauthCreds, oauthTokens, cfg] = await Promise.all([
    loadServiceAccountCredentials(),
    getOAuthClientCredentials(),
    readOAuthTokens(cookieRaw),
    readGaGscConfig(),
  ]);

  return {
    serviceAccountConfigured: Boolean(sa),
    serviceAccountEmail: sa?.client_email ?? null,
    serviceAccountProjectId: sa?.project_id ?? null,
    oauthClientConfigured: Boolean(oauthCreds.clientId && oauthCreds.clientSecret),
    oauthSignedIn: Boolean(oauthTokens?.accessToken || oauthTokens?.refreshToken),
    oauthEmail: oauthTokens?.email ?? null,
    mappings: cfg.mappings,
  };
}

function formatGoogleError(apiName: string, status: number, bodyText: string, identity: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    const msg = parsed.error?.message || bodyText;
    if (status === 403 && /has not been used|is disabled|PERMISSION_DENIED/i.test(msg)) {
      return `${apiName} (${status}): ${msg}. Ensure the API is enabled in Google Cloud Console and "${identity}" has Viewer permission on the property.`;
    }
    return `${apiName} (${status}): ${msg}`;
  } catch {
    const plain = bodyText
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return `${apiName} (${status}): ${plain.slice(0, 220)}`;
  }
}

export async function discoverGaAndGscProperties(cookieRaw?: string | null): Promise<{
  authMode: "oauth" | "service_account";
  identity: string;
  gscSites: DiscoveredGscSite[];
  ga4Properties: DiscoveredGa4Property[];
  errors: string[];
}> {
  const { token, authMode, identity } = await resolveGoogleApiToken(cookieRaw);
  const errors: string[] = [];
  let gscSites: DiscoveredGscSite[] = [];
  let ga4Properties: DiscoveredGa4Property[] = [];

  const [gscRes, gaRes] = await Promise.all([
    fetch("https://searchconsole.googleapis.com/webmasters/v3/sites", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }),
    fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }),
  ]);

  if (gscRes.ok) {
    const json = (await gscRes.json()) as {
      siteEntry?: { siteUrl: string; permissionLevel: string }[];
    };
    gscSites = (json.siteEntry ?? []).map((s) => ({
      siteUrl: s.siteUrl,
      permissionLevel: s.permissionLevel,
    }));
  } else {
    errors.push(formatGoogleError("Search Console", gscRes.status, await gscRes.text(), identity));
  }

  if (gaRes.ok) {
    const json = (await gaRes.json()) as {
      accountSummaries?: {
        displayName?: string;
        propertySummaries?: { property?: string; displayName?: string }[];
      }[];
    };
    for (const acc of json.accountSummaries ?? []) {
      for (const prop of acc.propertySummaries ?? []) {
        const rawId = String(prop.property || "").replace(/^properties\//, "");
        if (!rawId) continue;
        ga4Properties.push({
          propertyId: rawId,
          displayName: prop.displayName || rawId,
          accountName: acc.displayName || "GA4 Account",
        });
      }
    }
  } else {
    errors.push(formatGoogleError("Google Analytics Admin", gaRes.status, await gaRes.text(), identity));
  }

  return { authMode, identity, gscSites, ga4Properties, errors };
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function cleanGa4PropertyId(input: string): string {
  const trimmed = input.trim().replace(/^properties\//i, "");
  return /^\d+$/.test(trimmed) ? trimmed : "";
}

async function queryGscWindow(
  token: string,
  siteUrl: string,
  startDate: string,
  endDate: string,
  dimensions?: ("query" | "page" | "date")[],
  rowLimit = 25
) {
  const candidates = [siteUrl.trim()];
  if (/^https?:\/\//i.test(siteUrl.trim())) {
    const host = siteUrl
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .replace(/^www\./i, "");
    if (host) {
      candidates.push(`sc-domain:${host}`);
      if (!siteUrl.trim().endsWith("/")) candidates.push(`${siteUrl.trim()}/`);
    }
  }

  let lastStatus = 404;
  let lastBody = "";

  for (const candidate of Array.from(new Set(candidates))) {
    const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
      candidate
    )}/searchAnalytics/query`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        startDate,
        endDate,
        ...(dimensions ? { dimensions, rowLimit } : {}),
      }),
      cache: "no-store",
    });
    if (res.ok) {
      return (await res.json()) as {
        rows?: {
          keys?: string[];
          clicks: number;
          impressions: number;
          ctr: number;
          position: number;
        }[];
      };
    }
    lastStatus = res.status;
    lastBody = await res.text();
    // Only retry alternate property format on 403/404
    if (res.status !== 403 && res.status !== 404) break;
  }

  throw new Error(formatGoogleError("Search Console", lastStatus, lastBody, "connected Google account"));
}

async function queryGa4Metrics(
  token: string,
  propertyId: string,
  currStart: string,
  currEnd: string,
  prevStart: string,
  prevEnd: string,
  organicOnly: boolean
): Promise<{
  currSessions: number;
  prevSessions: number;
  currUsers: number;
  prevUsers: number;
  currConversions: number;
  prevConversions: number;
}> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`;
  const body: Record<string, unknown> = {
    dateRanges: [
      { startDate: currStart, endDate: currEnd, name: "current" },
      { startDate: prevStart, endDate: prevEnd, name: "previous" },
    ],
    metrics: [
      { name: "sessions" },
      { name: "totalUsers" },
      { name: "conversions" },
    ],
  };

  if (organicOnly) {
    body.dimensionFilter = {
      filter: {
        fieldName: "sessionDefaultChannelGroup",
        stringFilter: { matchType: "EXACT", value: "Organic Search" },
      },
    };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`GA4 Data API failed (${res.status}): ${await res.text()}`);
  }
  const json = (await res.json()) as {
    rows?: {
      dimensionValues?: { value?: string }[];
      metricValues?: { value?: string }[];
    }[];
  };

  let currSessions = 0;
  let prevSessions = 0;
  let currUsers = 0;
  let prevUsers = 0;
  let currConversions = 0;
  let prevConversions = 0;

  for (const row of json.rows ?? []) {
    const dr = row.dimensionValues?.[0]?.value;
    const vals = (row.metricValues ?? []).map((m) => Number(m.value ?? 0));
    if (dr === "previous") {
      prevSessions += vals[0] ?? 0;
      prevUsers += vals[1] ?? 0;
      prevConversions += vals[2] ?? 0;
    } else {
      currSessions += vals[0] ?? 0;
      currUsers += vals[1] ?? 0;
      currConversions += vals[2] ?? 0;
    }
  }

  return {
    currSessions,
    prevSessions,
    currUsers,
    prevUsers,
    currConversions,
    prevConversions,
  };
}

export interface GscDailyPoint {
  date: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

/**
 * Fetch daily GSC clicks, impressions, CTR, and average position over any window
 * (supports up to ~16 months of Search Console history, including pre-onboarding).
 */
export async function fetchGscDailyTimeline(params: {
  siteUrl: string;
  startDate: string;
  endDate: string;
  cookieRaw?: string | null;
}): Promise<{ points: GscDailyPoint[]; authMode: string; identity: string }> {
  const { token, authMode, identity } = await resolveGoogleApiToken(params.cookieRaw);
  const res = await queryGscWindow(
    token,
    params.siteUrl,
    params.startDate,
    params.endDate,
    ["date"],
    500
  );
  const points = (res.rows ?? [])
    .map((r) => ({
      date: r.keys?.[0] ?? "",
      clicks: Math.round(r.clicks ?? 0),
      impressions: Math.round(r.impressions ?? 0),
      ctr: Number(((r.ctr ?? 0) * 100).toFixed(2)),
      position: Number((r.position ?? 0).toFixed(1)),
    }))
    .filter((p) => Boolean(p.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  return { points, authMode, identity };
}

export async function syncClientGaAndGsc(params: {
  clientId: string;
  clientName: string;
  cadence: ComparisonCadence;
  gscSiteUrl?: string;
  ga4PropertyId?: string;
  cookieRaw?: string | null;
}): Promise<{
  report: WowMomReport;
  authMode: "oauth" | "service_account";
  identity: string;
  warnings: string[];
}> {
  const { token, authMode, identity } = await resolveGoogleApiToken(params.cookieRaw);
  const spanDays = params.cadence === "MOM" ? 28 : 7;
  // GSC finalizes metrics ~2 days behind today
  const currEnd = isoDateDaysAgo(2);
  const currStart = isoDateDaysAgo(2 + spanDays - 1);
  const prevEnd = isoDateDaysAgo(2 + spanDays);
  const prevStart = isoDateDaysAgo(2 + spanDays * 2 - 1);

  const kpis: Parameters<typeof summarizeWowMomReport>[0]["kpis"] = [];
  const queries: NonNullable<Parameters<typeof summarizeWowMomReport>[0]["queries"]> = [];
  const pages: NonNullable<Parameters<typeof summarizeWowMomReport>[0]["pages"]> = [];
  const warnings: string[] = [];

  const brandToken = params.clientName.toLowerCase().split(/\s+/)[0] || params.clientId;

  // 1. Live Google Search Console Sync
  const siteUrl = params.gscSiteUrl?.trim();
  if (siteUrl) {
    try {
      const [gscCurrTotal, gscPrevTotal, gscCurrQ, gscPrevQ, gscCurrP, gscPrevP] =
        await Promise.all([
          queryGscWindow(token, siteUrl, currStart, currEnd),
          queryGscWindow(token, siteUrl, prevStart, prevEnd),
          queryGscWindow(token, siteUrl, currStart, currEnd, ["query"], 25),
          queryGscWindow(token, siteUrl, prevStart, prevEnd, ["query"], 50),
          queryGscWindow(token, siteUrl, currStart, currEnd, ["page"], 25),
          queryGscWindow(token, siteUrl, prevStart, prevEnd, ["page"], 50),
        ]);

      const cRow = gscCurrTotal.rows?.[0];
      const pRow = gscPrevTotal.rows?.[0];
      kpis.push(
        {
          metric: "GSC Total Clicks",
          section: "Overall",
          unit: "count",
          previousValue: Math.round(pRow?.clicks ?? 0),
          currentValue: Math.round(cRow?.clicks ?? 0),
        },
        {
          metric: "GSC Total Impressions",
          section: "Overall",
          unit: "count",
          previousValue: Math.round(pRow?.impressions ?? 0),
          currentValue: Math.round(cRow?.impressions ?? 0),
        },
        {
          metric: "GSC Avg CTR (%)",
          section: "Overall",
          unit: "pct",
          previousValue: Number(((pRow?.ctr ?? 0) * 100).toFixed(2)),
          currentValue: Number(((cRow?.ctr ?? 0) * 100).toFixed(2)),
        },
        {
          metric: "GSC Avg Position",
          section: "Overall",
          unit: "rank",
          invertTrend: true,
          previousValue: Number((pRow?.position ?? 0).toFixed(1)),
          currentValue: Number((cRow?.position ?? 0).toFixed(1)),
        }
      );

      const prevQMap = new Map(
        (gscPrevQ.rows ?? []).map((r) => [r.keys?.[0] ?? "", r])
      );
      for (const r of gscCurrQ.rows ?? []) {
        const q = r.keys?.[0] ?? "";
        if (!q) continue;
        const pr = prevQMap.get(q);
        queries.push({
          query: q,
          isBranded: q.toLowerCase().includes(brandToken),
          prevClicks: Math.round(pr?.clicks ?? 0),
          currClicks: Math.round(r.clicks ?? 0),
          prevImpressions: Math.round(pr?.impressions ?? 0),
          currImpressions: Math.round(r.impressions ?? 0),
          prevPosition: pr?.position ? Number(pr.position.toFixed(1)) : null,
          currPosition: r.position ? Number(r.position.toFixed(1)) : null,
        });
      }

      const prevPMap = new Map(
        (gscPrevP.rows ?? []).map((r) => [r.keys?.[0] ?? "", r])
      );
      for (const r of gscCurrP.rows ?? []) {
        const pageUrl = r.keys?.[0] ?? "";
        if (!pageUrl) continue;
        const pr = prevPMap.get(pageUrl);
        pages.push({
          url: pageUrl,
          isBlog: /\/blog\//i.test(pageUrl),
          prevClicks: Math.round(pr?.clicks ?? 0),
          currClicks: Math.round(r.clicks ?? 0),
          prevImpressions: Math.round(pr?.impressions ?? 0),
          currImpressions: Math.round(r.impressions ?? 0),
        });
      }
    } catch (err) {
      warnings.push(err instanceof Error ? err.message : "GSC sync failed.");
    }
  }

  // 2. Live Google Analytics 4 Sync
  const cleanPropId = params.ga4PropertyId ? cleanGa4PropertyId(params.ga4PropertyId) : "";
  if (params.ga4PropertyId && !cleanPropId) {
    warnings.push(
      `GA4 Property ID "${params.ga4PropertyId}" is a placeholder. Enter the numeric GA4 Property ID (e.g. 345678901).`
    );
  } else if (cleanPropId) {
    try {
      const [allGa, orgGa] = await Promise.all([
        queryGa4Metrics(token, cleanPropId, currStart, currEnd, prevStart, prevEnd, false),
        queryGa4Metrics(token, cleanPropId, currStart, currEnd, prevStart, prevEnd, true),
      ]);
      kpis.push(
        {
          metric: "GA4 Organic Search Sessions",
          section: "Overall",
          unit: "count",
          previousValue: Math.round(orgGa.prevSessions),
          currentValue: Math.round(orgGa.currSessions),
        },
        {
          metric: "GA4 Organic Users",
          section: "Overall",
          unit: "count",
          previousValue: Math.round(orgGa.prevUsers),
          currentValue: Math.round(orgGa.currUsers),
        },
        {
          metric: "GA4 Total Sessions",
          section: "Overall",
          unit: "count",
          previousValue: Math.round(allGa.prevSessions),
          currentValue: Math.round(allGa.currSessions),
        },
        {
          metric: "GA4 Conversions",
          section: "Overall",
          unit: "count",
          previousValue: Math.round(allGa.prevConversions),
          currentValue: Math.round(allGa.currConversions),
        }
      );
    } catch (err) {
      warnings.push(err instanceof Error ? err.message : "GA4 sync failed.");
    }
  }

  if (kpis.length === 0) {
    throw new Error(
      warnings.join(" | ") ||
        "Neither a valid GSC Site URL nor a numeric GA4 Property ID succeeded."
    );
  }

  const report = summarizeWowMomReport({
    id: `gagsc_${params.cadence.toLowerCase()}_${params.clientId}_${Date.now()}`,
    clientId: params.clientId,
    cadence: params.cadence,
    currentPeriodLabel: `${currStart} → ${currEnd}`,
    previousPeriodLabel: `${prevStart} → ${prevEnd}`,
    kpis,
    queries,
    pages,
  });

  return { report, authMode, identity, warnings };
}

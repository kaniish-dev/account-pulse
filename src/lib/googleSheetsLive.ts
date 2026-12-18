/**
 * Live Read-Only Google Sheets API v4 Client (Service Account JWT)
 *
 * Uses native Node `crypto` + `fetch` with zero external SDK dependencies.
 * Reads `GOOGLE_SERVICE_ACCOUNT_FILE` (file path or JSON string),
 * `GOOGLE_SHEET_ID`, and `GOOGLE_SHEET_RANGE` from `.env`, plus per-client
 * spreadsheet mappings persisted in `.data/google-sheets-config.json`.
 *
 * PRD Rule: Read-only access only — NEVER writes back to client sheets.
 */
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import * as XLSX from "xlsx";
import type { ImplementationItem, ImplementationStatus } from "./blueprintHealth";
import type { KeywordProjectionInput } from "./keywordForecast";
import { parseSepWorkbook, type SepSnapshotSummary } from "./sepParser";
import { summarizeWowMomReport, type WowMomReport } from "./wowMom";
import { dataFilePath } from "./runtimeData";
import { getGaGscIntegrationSummary, resolveGoogleApiToken } from "./googleGaGsc";

type KpiInputRow = Parameters<typeof summarizeWowMomReport>[0]["kpis"][number];

export interface ServiceAccountCredentials {
  type?: string;
  project_id?: string;
  private_key_id?: string;
  private_key: string;
  client_email: string;
  token_uri?: string;
}

export interface ClientSheetMapping {
  clientId: string;
  spreadsheetId: string;
  spreadsheetUrl?: string;
  driveFolderId?: string;
  driveFolderUrl?: string;
  range: string;
  lastSyncedAt?: string;
  lastSheetTitle?: string;
  lastTabCount?: number;
  lastRowCount?: number;
}

export interface GoogleWorkspaceDriveConfig {
  rootFolderId?: string | null;
  rootFolderName?: string | null;
  masterSepTemplateId?: string | null;
}

export interface GoogleSheetsConfigStore {
  mappings: Record<string, ClientSheetMapping>;
  workspaceConfig?: GoogleWorkspaceDriveConfig;
}

const CONFIG_PATH = dataFilePath("google-sheets-config.json");
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";

const tokenCacheByScope = new Map<string, { token: string; expiresAtMs: number }>();

export function extractGoogleSheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

export async function loadServiceAccountCredentials(): Promise<ServiceAccountCredentials | null> {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_FILE?.trim();
  if (!raw) return null;

  try {
    let jsonStr = raw;
    if (!raw.startsWith("{")) {
      const resolved = path.isAbsolute(raw) ? raw : path.join(process.cwd(), raw);
      jsonStr = await fs.readFile(resolved, "utf8");
    }
    const parsed = JSON.parse(jsonStr) as Partial<ServiceAccountCredentials>;
    if (!parsed.client_email || !parsed.private_key) return null;
    return {
      type: parsed.type,
      project_id: parsed.project_id,
      private_key_id: parsed.private_key_id,
      private_key: parsed.private_key.replace(/\\n/g, "\n"),
      client_email: parsed.client_email,
      token_uri: parsed.token_uri || "https://oauth2.googleapis.com/token",
    };
  } catch {
    return null;
  }
}

export async function getGoogleAccessToken(scope: string = SHEETS_SCOPE): Promise<{
  token: string;
  clientEmail: string;
  projectId: string | null;
}> {
  const sa = await loadServiceAccountCredentials();
  if (!sa) {
    throw new Error(
      "Google Service Account credentials not configured. Set GOOGLE_SERVICE_ACCOUNT_FILE in .env (e.g. ./credentials/service-account.json)."
    );
  }

  const nowMs = Date.now();
  const cacheKey = `${sa.client_email}::${scope}`;
  const cached = tokenCacheByScope.get(cacheKey);
  if (cached && cached.expiresAtMs - 60_000 > nowMs) {
    return {
      token: cached.token,
      clientEmail: sa.client_email,
      projectId: sa.project_id ?? null,
    };
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");

  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: sa.client_email,
    scope,
    aud: tokenUri,
    iat,
    exp,
  })}`;

  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), sa.private_key).toString("base64url");
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      `Google OAuth token exchange failed (${res.status}): ${data.error_description || data.error || "Unknown error"}`
    );
  }

  tokenCacheByScope.set(cacheKey, {
    token: data.access_token,
    expiresAtMs: nowMs + (data.expires_in ?? 3600) * 1000,
  });

  return {
    token: data.access_token,
    clientEmail: sa.client_email,
    projectId: sa.project_id ?? null,
  };
}

export async function readGoogleSheetsConfig(): Promise<GoogleSheetsConfigStore> {
  const defaultSheetId = extractGoogleSheetId(process.env.GOOGLE_SHEET_ID?.trim() || "");
  const defaultRange = process.env.GOOGLE_SHEET_RANGE?.trim() || "Sheet1!A1:Z1000";

  const initial: GoogleSheetsConfigStore = {
    mappings: defaultSheetId
      ? {
          costseg: {
            clientId: "costseg",
            spreadsheetId: defaultSheetId,
            range: defaultRange,
          },
        }
      : {},
  };

  try {
    const raw = await fs.readFile(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<GoogleSheetsConfigStore>;
    return {
      mappings: {
        ...initial.mappings,
        ...(parsed.mappings ?? {}),
      },
      workspaceConfig: parsed.workspaceConfig,
    };
  } catch {
    return initial;
  }
}

export async function writeGoogleSheetsConfig(config: GoogleSheetsConfigStore): Promise<void> {
  await fs.mkdir(path.dirname(CONFIG_PATH), { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), "utf8");
}

export async function getGoogleSheetsIntegrationSummary(cookieRaw?: string | null) {
  const [sa, gaGsc] = await Promise.all([
    loadServiceAccountCredentials(),
    getGaGscIntegrationSummary(cookieRaw),
  ]);
  const defaultSheetId = extractGoogleSheetId(process.env.GOOGLE_SHEET_ID?.trim() || "");
  const defaultRange = process.env.GOOGLE_SHEET_RANGE?.trim() || "Sheet1!A1:Z1000";
  return {
    configured: Boolean(sa) || gaGsc.oauthSignedIn,
    serviceAccountConfigured: Boolean(sa),
    serviceAccountEmail: sa?.client_email ?? null,
    projectId: sa?.project_id ?? null,
    oauthSignedIn: gaGsc.oauthSignedIn,
    oauthEmail: gaGsc.oauthEmail,
    defaultSheetId: defaultSheetId || null,
    defaultRange,
  };
}

export async function fetchGoogleSheetMetadata(
  spreadsheetIdInput: string,
  cookieRaw?: string | null
): Promise<{
  spreadsheetId: string;
  title: string;
  tabs: string[];
}> {
  const spreadsheetId = extractGoogleSheetId(spreadsheetIdInput);
  if (!spreadsheetId) throw new Error("Missing Google Sheet ID.");

  const { token, identity } = await resolveGoogleApiToken(cookieRaw, undefined, SHEETS_SCOPE);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets.properties.title`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
    error?: { message?: string; status?: string };
  };

  if (!res.ok) {
    if (res.status === 403 || res.status === 404) {
      throw new Error(
        `Sheet access error (${res.status}): ${json.error?.message || "Permission denied"}. Ensure "${identity}" has access to this Google Sheet.`
      );
    }
    throw new Error(`Google Sheets API error (${res.status}): ${json.error?.message || "Failed to read metadata"}`);
  }

  return {
    spreadsheetId,
    title: json.properties?.title || spreadsheetId,
    tabs: (json.sheets ?? []).map((s) => s.properties?.title || "").filter(Boolean),
  };
}

export async function readGoogleSheetValues(
  spreadsheetIdInput: string,
  range: string,
  cookieRaw?: string | null
): Promise<{
  resolvedRange: string;
  values: string[][];
}> {
  const spreadsheetId = extractGoogleSheetId(spreadsheetIdInput);
  const { token } = await resolveGoogleApiToken(cookieRaw, undefined, SHEETS_SCOPE);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    range?: string;
    values?: (string | number | boolean)[][];
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(`Google Sheets values error (${res.status}): ${json.error?.message || "Failed to read range"}`);
  }

  return {
    resolvedRange: json.range || range,
    values: (json.values ?? []).map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))),
  };
}

export async function fetchAllTabsAsMatrices(
  spreadsheetIdInput: string,
  preferredRange?: string,
  cookieRaw?: string | null
): Promise<{
  spreadsheetId: string;
  title: string;
  tabs: string[];
  sheetsData: Record<string, string[][]>;
  previewTab: string;
  previewRows: string[][];
}> {
  const meta = await fetchGoogleSheetMetadata(spreadsheetIdInput, cookieRaw);
  const { token } = await resolveGoogleApiToken(cookieRaw, undefined, SHEETS_SCOPE);

  // Read up to 20 tabs in one batchGet request for fast, quota-friendly syncing.
  const targetTabs = meta.tabs.slice(0, 20);
  const rangeSuffix =
    preferredRange && preferredRange.includes("!")
      ? preferredRange.split("!")[1] || "A1:AZ400"
      : "A1:AZ400";
  const explicitTab =
    preferredRange && preferredRange.includes("!")
      ? preferredRange.split("!")[0].replace(/^'|'$/g, "").trim()
      : "";

  const rangesToFetch = targetTabs.map((t) => `'${t.replace(/'/g, "''")}'!${rangeSuffix}`);
  const params = new URLSearchParams();
  for (const r of rangesToFetch) params.append("ranges", r);
  params.set("valueRenderOption", "UNFORMATTED_VALUE");

  const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    meta.spreadsheetId
  )}/values:batchGet?${params.toString()}`;

  const res = await fetch(batchUrl, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    valueRanges?: { range?: string; values?: (string | number | boolean)[][] }[];
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(`Google Sheets batchGet error (${res.status}): ${json.error?.message || "Batch read failed"}`);
  }

  const sheetsData: Record<string, string[][]> = {};
  (json.valueRanges ?? []).forEach((vr, idx) => {
    const tabName = targetTabs[idx] || `Sheet${idx + 1}`;
    sheetsData[tabName] = (vr.values ?? []).map((row) =>
      row.map((cell) => (cell === null || cell === undefined ? "" : String(cell)))
    );
  });

  // Pick preview tab: explicit tab if present in workbook, else Weekly/SEO/Task/first populated tab.
  const previewTab =
    (explicitTab && sheetsData[explicitTab] ? explicitTab : null) ||
    targetTabs.find((t) => /weekly kpi|seo kpi|mom|summary|task tracker/i.test(t) && (sheetsData[t]?.length ?? 0) > 1) ||
    targetTabs[0] ||
    "Sheet1";

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.title,
    tabs: meta.tabs,
    sheetsData,
    previewTab,
    previewRows: (sheetsData[previewTab] ?? []).slice(0, 12),
  };
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/,/g, "").replace(/%$/, "").trim();
  if (!s || s === "-" || /^n\/?a$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseKpisFromSheetMatrix(
  clientId: string,
  sheetTitle: string,
  weeklyMatrix: string[][] | undefined,
  aiMatrix: string[][] | undefined
): WowMomReport | null {
  if (!weeklyMatrix || weeklyMatrix.length < 3) return null;

  // Find header row with dates/weeks (row 0 or row 1)
  const headerRow = weeklyMatrix[0] ?? [];
  const subHeaderRow = weeklyMatrix[1] ?? [];

  // Find rightmost 2 columns that actually have numeric KPI values across KPI rows
  const candidateCols: number[] = [];
  const maxCol = Math.max(headerRow.length, subHeaderRow.length);
  for (let c = 1; c < maxCol; c++) {
    let numericHits = 0;
    for (let r = 2; r < Math.min(weeklyMatrix.length, 22); r++) {
      if (toNum(weeklyMatrix[r]?.[c]) !== null) numericHits++;
    }
    if (numericHits >= 3) candidateCols.push(c);
  }

  if (candidateCols.length < 2) return null;
  const prevCol = candidateCols[candidateCols.length - 2];
  const currCol = candidateCols[candidateCols.length - 1];
  const prevLabel = `${headerRow[prevCol] || ""} ${subHeaderRow[prevCol] || ""}`.replace(/\s+/g, " ").trim() || "Previous";
  const currLabel = `${headerRow[currCol] || ""} ${subHeaderRow[currCol] || ""}`.replace(/\s+/g, " ").trim() || "Current";

  const kpis: KpiInputRow[] = [];
  for (let r = 2; r < Math.min(weeklyMatrix.length, 25); r++) {
    const label = (weeklyMatrix[r]?.[0] || "").trim();
    if (!label) continue;
    const prevVal = toNum(weeklyMatrix[r]?.[prevCol]);
    const currVal = toNum(weeklyMatrix[r]?.[currCol]);
    if (prevVal === null || currVal === null) continue;

    const lower = label.toLowerCase();
    const isCtr = lower.includes("ctr");
    const isRank = lower.includes("position");
    const unit: KpiInputRow["unit"] = isCtr ? "pct" : isRank ? "rank" : "count";
    const section: KpiInputRow["section"] =
      lower.includes("non-branded") || lower.includes("branded")
        ? "Branded vs Non-Branded"
        : lower.includes("blog")
          ? "Blog"
          : lower.includes("ai") || lower.includes("llm") || lower.includes("chatgpt")
            ? "AI & LLM"
            : "Overall";

    // Normalize decimal CTR ratios (e.g. 0.027 -> 2.7%) vs already-percentage values
    const normPrev = isCtr && prevVal > 0 && prevVal < 1 ? Math.round(prevVal * 10000) / 100 : prevVal;
    const normCurr = isCtr && currVal > 0 && currVal < 1 ? Math.round(currVal * 10000) / 100 : currVal;

    kpis.push({
      metric: label,
      section,
      unit,
      previousValue: normPrev,
      currentValue: normCurr,
      invertTrend: isRank,
    });
  }

  // Optionally supplement with AI & LLM KPIs tab if present
  if (aiMatrix && aiMatrix.length >= 4) {
    const aiCols: number[] = [];
    const aiMaxCol = Math.max(...aiMatrix.slice(0, 12).map((r) => r.length));
    for (let c = 1; c < aiMaxCol; c++) {
      let hits = 0;
      for (let r = 2; r < Math.min(aiMatrix.length, 18); r++) {
        if (toNum(aiMatrix[r]?.[c]) !== null) hits++;
      }
      if (hits >= 2) aiCols.push(c);
    }
    if (aiCols.length >= 2) {
      const aPrev = aiCols[aiCols.length - 2];
      const aCurr = aiCols[aiCols.length - 1];
      for (let r = 2; r < Math.min(aiMatrix.length, 18); r++) {
        const label = (aiMatrix[r]?.[0] || "").trim();
        if (!label) continue;
        if (kpis.some((k) => k.metric.toLowerCase() === label.toLowerCase())) continue;
        const p = toNum(aiMatrix[r]?.[aPrev]);
        const cu = toNum(aiMatrix[r]?.[aCurr]);
        if (p === null || cu === null) continue;
        kpis.push({
          metric: label,
          section: "AI & LLM",
          unit: label.toLowerCase().includes("ctr") ? "pct" : "count",
          previousValue: p,
          currentValue: cu,
        });
      }
    }
  }

  if (kpis.length === 0) return null;

  return summarizeWowMomReport({
    id: `live_wow_${clientId}_${Date.now()}`,
    clientId,
    cadence: "WOW",
    currentPeriodLabel: `${currLabel} · Live Sheet (${sheetTitle})`,
    previousPeriodLabel: prevLabel,
    kpis: kpis.slice(0, 14),
    queries: [],
    pages: [],
    genAiRows: [],
  });
}

function parseImplementationTasksFromMatrix(
  clientId: string,
  matrix: string[][] | undefined
): ImplementationItem[] {
  if (!matrix || matrix.length < 2) return [];
  const headerIdx = matrix.findIndex((r) =>
    r.some((c) => /^(tasks?|task name|deliverables?)$/i.test(c.trim()))
  );
  if (headerIdx < 0) return [];
  const headers = matrix[headerIdx].map((h) => h.trim().toLowerCase());
  const taskCol = headers.findIndex((h) => h === "tasks" || h === "task" || h === "deliverables");
  if (taskCol < 0) return [];
  const obbCol = headers.findIndex((h) => h.includes("obbserv") && h.includes("status"));
  const clientStatusCol = headers.findIndex(
    (h) => (h.includes("status -") || h.includes("brand") || h.includes("client") || h.includes("ab coffee")) && !h.includes("obbserv")
  );
  const etaCol = headers.findIndex((h) => h.includes("eta") || h.includes("date"));

  const out: ImplementationItem[] = [];
  for (let r = headerIdx + 1; r < matrix.length && out.length < 20; r++) {
    const row = matrix[r];
    const name = (row[taskCol] || "").trim();
    if (!name || /^\d+$/.test(name)) continue;

    const obb = obbCol >= 0 ? (row[obbCol] || "").trim() : "";
    const cli = clientStatusCol >= 0 ? (row[clientStatusCol] || "").trim() : "";
    const lowerCli = cli.toLowerCase();
    const lowerObb = obb.toLowerCase();

    let status: ImplementationStatus = "In progress";
    let responsibleParty: "Agency" | "Client" = "Agency";

    if (lowerCli.includes("implementation pending")) {
      status = "Shared with client";
      responsibleParty = "Client";
    } else if (lowerCli.includes("approval")) {
      status = "Awaiting client approval";
      responsibleParty = "Client";
    } else if (lowerCli.includes("approved") || lowerCli.includes("implemented") || lowerCli.includes("live")) {
      status = "Verified";
    } else if (lowerObb === "done" || lowerObb === "completed") {
      status = "Verified";
    } else if (lowerObb.includes("not started")) {
      status = "Not shared";
    }

    const lowerName = name.toLowerCase();
    const category: ImplementationItem["category"] =
      lowerName.includes("schema") || lowerName.includes("tech") || lowerName.includes("migration")
        ? "Technical"
        : lowerName.includes("llm") || lowerName.includes("prompt") || lowerName.includes("reddit") || lowerName.includes("ai")
          ? "GEO / AI"
          : lowerName.includes("backlink") || lowerName.includes("gp") || lowerName.includes("guest")
            ? "Off-Page"
            : lowerName.includes("blog") || lowerName.includes("content")
              ? "Content"
              : "On-Page";

    out.push({
      id: `live_imp_${clientId}_${r}`,
      clientId,
      recommendation: name,
      category,
      recommendedDate: (etaCol >= 0 ? row[etaCol] : "") || new Date().toISOString().slice(0, 10),
      responsibleParty,
      status,
      blocker: cli || obb || undefined,
    });
  }
  return out;
}

function parseKeywordsFromMatrices(
  sheetsData: Record<string, string[][]>
): KeywordProjectionInput[] {
  const kwTab = Object.keys(sheetsData).find((k) =>
    /keyword tracker|pillar.*keyword/i.test(k)
  );
  if (!kwTab) return [];
  const matrix = sheetsData[kwTab] ?? [];
  const headerIdx = matrix.findIndex((r) =>
    r.some((c) => /^keywords?$/i.test(c.trim()))
  );
  if (headerIdx < 0) return [];
  const headers = matrix[headerIdx].map((h) => h.trim().toLowerCase());
  const kwCol = headers.findIndex((h) => h === "keywords" || h === "keyword");
  if (kwCol < 0) return [];
  const svCol = headers.findIndex((h) => h.includes("search volume") || h === "volume" || h === "sv");

  const out: KeywordProjectionInput[] = [];
  for (let r = headerIdx + 1; r < matrix.length && out.length < 30; r++) {
    const row = matrix[r];
    const kw = (row[kwCol] || "").trim();
    if (!kw || /^total/i.test(kw) || /^ranking in/i.test(kw)) continue;
    const sv = svCol >= 0 ? toNum(row[svCol]) : null;
    // Find rightmost populated rank column after search volume
    let latestRank: string | number | null = null;
    for (let c = row.length - 1; c > kwCol; c--) {
      if (c === svCol || headers[c]?.includes("ahref")) continue;
      const cell = (row[c] || "").trim();
      if (!cell || /^not tracking$/i.test(cell)) continue;
      const num = toNum(cell);
      latestRank = num !== null ? num : cell;
      break;
    }
    out.push({
      keyword: kw,
      pageType: kwTab.toLowerCase().includes("blog") ? "Blog" : "Pillar",
      searchVolume: sv,
      currentRank: latestRank,
      hasAiOverview: false,
    });
  }
  return out;
}

export async function syncLiveGoogleSheetForClient(params: {
  clientId: string;
  spreadsheetId: string;
  range?: string;
  existingSnapshots: { id: string; contentHash: string }[];
  cookieRaw?: string | null;
}): Promise<{
  title: string;
  spreadsheetId: string;
  tabs: string[];
  previewTab: string;
  previewRows: string[][];
  snapshot: SepSnapshotSummary;
  liveWowReport: WowMomReport | null;
  liveImplementations: ImplementationItem[];
  liveKeywords: KeywordProjectionInput[];
}> {
  const fetched = await fetchAllTabsAsMatrices(
    params.spreadsheetId,
    params.range,
    params.cookieRaw
  );

  // Build in-memory XLSX workbook from live Sheets matrices so deterministic SEP parser works identically.
  const wb = XLSX.utils.book_new();
  for (const tabName of fetched.tabs) {
    const matrix = fetched.sheetsData[tabName];
    if (!matrix) continue;
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    // Excel sheet names max 31 chars
    XLSX.utils.book_append_sheet(wb, ws, tabName.slice(0, 31));
  }
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const snapshot = parseSepWorkbook({
    buffer,
    fileName: `Live Sheet: ${fetched.title}`,
    clientId: params.clientId,
    existingSnapshots: params.existingSnapshots,
  });

  const weeklyTab = fetched.tabs.find((t) => /^(weekly kpi|new weekly kpis|seo kpis)$/i.test(t.trim()));
  const aiTab = fetched.tabs.find((t) => /^ai\s*&\s*llm kpis$/i.test(t.trim()));
  const taskTab = fetched.tabs.find((t) => /^task tracker$/i.test(t.trim()));

  const liveWowReport = parseKpisFromSheetMatrix(
    params.clientId,
    fetched.title,
    weeklyTab ? fetched.sheetsData[weeklyTab] : undefined,
    aiTab ? fetched.sheetsData[aiTab] : undefined
  );
  const liveImplementations = parseImplementationTasksFromMatrix(
    params.clientId,
    taskTab ? fetched.sheetsData[taskTab] : undefined
  );
  const liveKeywords = parseKeywordsFromMatrices(fetched.sheetsData);

  if (liveKeywords.length > 0 && snapshot.keywords.length === 0) {
    snapshot.keywords = liveKeywords.map((k) => ({
      keyword: k.keyword,
      pageType: k.pageType ?? "Pillar",
      searchVolume: k.searchVolume,
      currentRank: k.currentRank as string | number | null,
    }));
  }

  return {
    title: fetched.title,
    spreadsheetId: fetched.spreadsheetId,
    tabs: fetched.tabs,
    previewTab: fetched.previewTab,
    previewRows: fetched.previewRows,
    snapshot,
    liveWowReport,
    liveImplementations,
    liveKeywords,
  };
}

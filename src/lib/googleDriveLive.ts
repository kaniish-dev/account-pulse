/**
 * Live Google Drive & SEP Provisioning Client (My Drive + Shared Drives)
 *
 * Uses native `fetch` with Google OAuth (preferred) or Service Account JWT.
 * Enforces strict client-relevance scoping so personal Drive files are never
 * listed or surfaced unless inside a linked client folder / agency root folder
 * or explicitly matched to a client name/domain/search query.
 */
import * as XLSX from "xlsx";
import { resolveGoogleApiToken } from "./googleGaGsc";
import {
  extractGoogleSheetId,
  fetchGoogleSheetMetadata,
  readGoogleSheetValues,
  readGoogleSheetsConfig,
  writeGoogleSheetsConfig,
} from "./googleSheetsLive";
import { getClient, updateClient } from "./store";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";

export const DRIVE_MIME = {
  folder: "application/vnd.google-apps.folder",
  sheet: "application/vnd.google-apps.spreadsheet",
  doc: "application/vnd.google-apps.document",
  pdf: "application/pdf",
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
} as const;

const WORK_MIMES = new Set<string>([
  DRIVE_MIME.folder,
  DRIVE_MIME.sheet,
  DRIVE_MIME.doc,
  DRIVE_MIME.pdf,
  DRIVE_MIME.csv,
  DRIVE_MIME.xlsx,
  DRIVE_MIME.xls,
]);

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  modifiedTime?: string;
  parents?: string[];
  kindLabel: "Folder" | "Google Sheet" | "Excel / CSV" | "Google Doc" | "PDF" | "File";
}

export function extractGoogleDriveFolderId(input: string): string {
  const trimmed = input.trim();
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9-_]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (idMatch?.[1]) return idMatch[1];
  return trimmed;
}

export function classifyDriveMime(mimeType: string): DriveFileSummary["kindLabel"] {
  if (mimeType === DRIVE_MIME.folder) return "Folder";
  if (mimeType === DRIVE_MIME.sheet) return "Google Sheet";
  if (mimeType === DRIVE_MIME.xlsx || mimeType === DRIVE_MIME.xls || mimeType === DRIVE_MIME.csv) {
    return "Excel / CSV";
  }
  if (mimeType === DRIVE_MIME.doc) return "Google Doc";
  if (mimeType === DRIVE_MIME.pdf) return "PDF";
  return "File";
}

function tokenize(text: string, minLen = 3): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= minLen);
}

/**
 * Relevance guard: ensures only client-relevant folders/files are surfaced
 * when browsing Drive outside an already-linked client folder.
 */
export function isRelevantToClient(
  item: { name: string; mimeType: string; parents?: string[] },
  opts: {
    clientName?: string;
    clientDomain?: string;
    query?: string;
    rootFolderId?: string | null;
  }
): boolean {
  if (!WORK_MIMES.has(item.mimeType)) return false;

  const nameLower = item.name.toLowerCase();
  const queryTokens = tokenize(opts.query ?? "", 2);

  // Inside the configured agency Root Clients folder: allow items matching optional query.
  if (opts.rootFolderId && item.parents?.includes(opts.rootFolderId)) {
    return queryTokens.length === 0 || queryTokens.every((t) => nameLower.includes(t));
  }

  const domainRoot = (opts.clientDomain ?? "")
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[./]/)[0];

  const clientTokens = [
    ...tokenize(opts.clientName ?? "", 3),
    ...(domainRoot && domainRoot.length >= 3 ? [domainRoot] : []),
  ];

  // Never dump arbitrary personal Drive files if no root folder, query, or client context exists.
  if (queryTokens.length === 0 && clientTokens.length === 0) {
    return false;
  }

  const matchesQuery =
    queryTokens.length > 0 && queryTokens.every((t) => nameLower.includes(t));
  const matchesClient =
    clientTokens.length > 0 && clientTokens.some((t) => nameLower.includes(t));

  if (queryTokens.length > 0) {
    return matchesQuery;
  }
  return matchesClient;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function formatDriveFile(raw: {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  modifiedTime?: string;
  parents?: string[];
}): DriveFileSummary {
  const defaultLink =
    raw.mimeType === DRIVE_MIME.folder
      ? `https://drive.google.com/drive/folders/${raw.id}`
      : raw.mimeType === DRIVE_MIME.sheet
        ? `https://docs.google.com/spreadsheets/d/${raw.id}/edit`
        : `https://drive.google.com/file/d/${raw.id}/view`;

  return {
    id: raw.id,
    name: raw.name,
    mimeType: raw.mimeType,
    webViewLink: raw.webViewLink || defaultLink,
    modifiedTime: raw.modifiedTime,
    parents: raw.parents,
    kindLabel: classifyDriveMime(raw.mimeType),
  };
}

async function driveFetch<T>(
  url: string,
  token: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(
      `Google Drive API error (${res.status}): ${json?.error?.message || "Request failed"}`
    );
  }
  return json;
}

/**
 * List folders only (for selecting a Workspace Root folder or an existing Client folder).
 * Includes both My Drive and Shared Drives.
 */
export async function listDriveFolders(params: {
  cookieRaw?: string | null;
  parentId?: string | null;
  query?: string;
}): Promise<{ authMode: string; identity: string; folders: DriveFileSummary[] }> {
  const { token, authMode, identity } = await resolveGoogleApiToken(
    params.cookieRaw,
    undefined,
    DRIVE_SCOPE
  );

  const clauses = [
    `mimeType = '${DRIVE_MIME.folder}'`,
    "trashed = false",
  ];
  if (params.parentId) {
    clauses.push(`'${escapeDriveQuery(params.parentId)}' in parents`);
  }
  if (params.query?.trim()) {
    clauses.push(`name contains '${escapeDriveQuery(params.query.trim())}'`);
  }

  const qs = new URLSearchParams({
    q: clauses.join(" and "),
    fields: "files(id,name,mimeType,webViewLink,modifiedTime,parents)",
    orderBy: "modifiedTime desc",
    pageSize: "40",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const data = await driveFetch<{
    files?: {
      id: string;
      name: string;
      mimeType: string;
      webViewLink?: string;
      modifiedTime?: string;
      parents?: string[];
    }[];
  }>(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`, token);

  return {
    authMode,
    identity,
    folders: (data.files ?? []).map(formatDriveFile),
  };
}

/**
 * Search Drive strictly for folders & spreadsheets relevant to a specific client.
 * Never returns personal/unrelated files when no query or client context matches.
 */
export async function searchRelevantDriveForClient(params: {
  cookieRaw?: string | null;
  clientName?: string;
  clientDomain?: string;
  query?: string;
  rootFolderId?: string | null;
}): Promise<{ authMode: string; identity: string; files: DriveFileSummary[] }> {
  const { token, authMode, identity } = await resolveGoogleApiToken(
    params.cookieRaw,
    undefined,
    DRIVE_SCOPE
  );

  const searchTerms = params.query?.trim();
  const domainRoot = (params.clientDomain ?? "")
    .toLowerCase()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[./]/)[0];

  const clauses: string[] = [
    "trashed = false",
    `(mimeType = '${DRIVE_MIME.folder}' or mimeType = '${DRIVE_MIME.sheet}' or mimeType = '${DRIVE_MIME.xlsx}' or mimeType = '${DRIVE_MIME.csv}')`,
  ];

  if (params.rootFolderId) {
    clauses.push(`'${escapeDriveQuery(params.rootFolderId)}' in parents`);
  }

  if (searchTerms) {
    clauses.push(`name contains '${escapeDriveQuery(searchTerms)}'`);
  } else if (!params.rootFolderId) {
    const candidateTerms = [
      ...tokenize(params.clientName ?? "", 3).slice(0, 3),
      ...(domainRoot && domainRoot.length >= 3 ? [domainRoot] : []),
    ];
    if (candidateTerms.length === 0) {
      return { authMode, identity, files: [] };
    }
    const orPart = candidateTerms
      .map((t) => `name contains '${escapeDriveQuery(t)}'`)
      .join(" or ");
    clauses.push(`(${orPart})`);
  }

  const qs = new URLSearchParams({
    q: clauses.join(" and "),
    fields: "files(id,name,mimeType,webViewLink,modifiedTime,parents)",
    orderBy: "modifiedTime desc",
    pageSize: "50",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const data = await driveFetch<{
    files?: {
      id: string;
      name: string;
      mimeType: string;
      webViewLink?: string;
      modifiedTime?: string;
      parents?: string[];
    }[];
  }>(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`, token);

  const filtered = (data.files ?? [])
    .filter((f) =>
      isRelevantToClient(f, {
        clientName: params.clientName,
        clientDomain: params.clientDomain,
        query: params.query,
        rootFolderId: params.rootFolderId,
      })
    )
    .map(formatDriveFile);

  return { authMode, identity, files: filtered };
}

/**
 * List ONLY files inside a specific client's linked Drive folder.
 */
export async function listClientFolderFiles(params: {
  cookieRaw?: string | null;
  folderId: string;
}): Promise<{ authMode: string; identity: string; files: DriveFileSummary[] }> {
  const folderId = extractGoogleDriveFolderId(params.folderId);
  if (!folderId) throw new Error("Drive folder ID is required.");

  const { token, authMode, identity } = await resolveGoogleApiToken(
    params.cookieRaw,
    undefined,
    DRIVE_SCOPE
  );

  const qs = new URLSearchParams({
    q: `'${escapeDriveQuery(folderId)}' in parents and trashed = false`,
    fields: "files(id,name,mimeType,webViewLink,modifiedTime,parents)",
    orderBy: "folder,modifiedTime desc",
    pageSize: "100",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true",
  });

  const data = await driveFetch<{
    files?: {
      id: string;
      name: string;
      mimeType: string;
      webViewLink?: string;
      modifiedTime?: string;
      parents?: string[];
    }[];
  }>(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`, token);

  const files = (data.files ?? [])
    .filter((f) => WORK_MIMES.has(f.mimeType))
    .map(formatDriveFile);

  return { authMode, identity, files };
}

/**
 * Read a preview of a client-folder file (Google Sheet, Excel/CSV, or Google Doc).
 */
export async function readDriveFilePreview(params: {
  cookieRaw?: string | null;
  fileId: string;
  mimeType?: string;
}): Promise<{
  kind: "sheet" | "table" | "doc";
  title: string;
  tabs?: string[];
  rows?: string[][];
  text?: string;
}> {
  const { token } = await resolveGoogleApiToken(
    params.cookieRaw,
    undefined,
    DRIVE_SCOPE
  );

  const meta = await driveFetch<{ id: string; name: string; mimeType: string }>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      params.fileId
    )}?fields=id,name,mimeType&supportsAllDrives=true`,
    token
  );
  const mime = params.mimeType || meta.mimeType;

  if (mime === DRIVE_MIME.sheet) {
    const sheetMeta = await fetchGoogleSheetMetadata(meta.id, params.cookieRaw);
    const firstTab = sheetMeta.tabs[0] || "Sheet1";
    const vals = await readGoogleSheetValues(
      meta.id,
      `'${firstTab.replace(/'/g, "''")}'!A1:Z20`,
      params.cookieRaw
    );
    return {
      kind: "sheet",
      title: sheetMeta.title,
      tabs: sheetMeta.tabs,
      rows: vals.values.slice(0, 12),
    };
  }

  if (mime === DRIVE_MIME.doc) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        meta.id
      )}/export?mimeType=text/plain&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
    );
    if (!res.ok) throw new Error(`Failed to export Google Doc (${res.status})`);
    const text = (await res.text()).slice(0, 4000);
    return { kind: "doc", title: meta.name, text };
  }

  if (mime === DRIVE_MIME.csv || mime === DRIVE_MIME.xlsx || mime === DRIVE_MIME.xls) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        meta.id
      )}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }
    );
    if (!res.ok) throw new Error(`Failed to download file (${res.status})`);
    const buf = Buffer.from(await res.arrayBuffer());
    const wb = XLSX.read(buf, { type: "buffer" });
    const firstSheet = wb.SheetNames[0];
    const ws = firstSheet ? wb.Sheets[firstSheet] : undefined;
    const rows = ws
      ? (XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as string[][]).slice(0, 12)
      : [];
    return {
      kind: "table",
      title: meta.name,
      tabs: wb.SheetNames,
      rows,
    };
  }

  return {
    kind: "doc",
    title: meta.name,
    text: `File "${meta.name}" (${classifyDriveMime(mime)}) is linked inside the client folder.`,
  };
}

export async function createDriveFolder(params: {
  cookieRaw?: string | null;
  name: string;
  parentFolderId?: string | null;
}): Promise<{ folderId: string; folderUrl: string; name: string }> {
  const { token } = await resolveGoogleApiToken(
    params.cookieRaw,
    undefined,
    DRIVE_SCOPE
  );

  const payload: Record<string, unknown> = {
    name: params.name.trim(),
    mimeType: DRIVE_MIME.folder,
  };
  if (params.parentFolderId) {
    payload.parents = [extractGoogleDriveFolderId(params.parentFolderId)];
  }

  const created = await driveFetch<{ id: string; name: string; webViewLink?: string }>(
    "https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name,webViewLink",
    token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );

  return {
    folderId: created.id,
    folderUrl: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
    name: created.name,
  };
}

async function moveDriveFileToFolder(
  token: string,
  fileId: string,
  targetFolderId: string
): Promise<void> {
  const meta = await driveFetch<{ parents?: string[] }>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?fields=parents&supportsAllDrives=true`,
    token
  );
  const removeParents = (meta.parents ?? []).join(",");
  const qs = new URLSearchParams({
    addParents: targetFolderId,
    supportsAllDrives: "true",
    fields: "id,parents",
  });
  if (removeParents) qs.set("removeParents", removeParents);

  await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${qs.toString()}`,
    token,
    { method: "PATCH" }
  );
}

/**
 * Create a client folder in Google Drive (or reuse existingFolderId) and
 * provision a Master SEP Google Sheet inside that folder (copied from a template
 * if configured, or created with structured SEP tabs).
 */
export async function provisionClientDriveAndSep(params: {
  cookieRaw?: string | null;
  clientId?: string;
  clientName: string;
  domain?: string;
  existingFolderId?: string | null;
  parentFolderId?: string | null;
  templateSpreadsheetId?: string | null;
}): Promise<{
  folderId: string;
  folderUrl: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  authMode: string;
  identity: string;
}> {
  const cleanName = params.clientName.trim();
  if (!cleanName) throw new Error("Client name is required to create Drive folder & SEP.");

  const { token, authMode, identity } = await resolveGoogleApiToken(
    params.cookieRaw,
    undefined,
    DRIVE_SCOPE
  );
  const config = await readGoogleSheetsConfig();
  const rootParent =
    params.parentFolderId || config.workspaceConfig?.rootFolderId || null;

  // 1. Reuse existing client folder or create a new centralized folder in Drive.
  let folderId = params.existingFolderId
    ? extractGoogleDriveFolderId(params.existingFolderId)
    : "";
  let folderUrl = folderId ? `https://drive.google.com/drive/folders/${folderId}` : "";

  if (!folderId) {
    const createdFolder = await createDriveFolder({
      cookieRaw: params.cookieRaw,
      name: cleanName,
      parentFolderId: rootParent,
    });
    folderId = createdFolder.folderId;
    folderUrl = createdFolder.folderUrl;
  }

  // 2. Create SEP Sheet inside the client's folder (template copy or structured blank).
  const sepTitle = `${cleanName} - Master SEP`;
  const templateId = extractGoogleSheetId(
    params.templateSpreadsheetId || config.workspaceConfig?.masterSepTemplateId || ""
  );

  let spreadsheetId = "";
  let spreadsheetUrl = "";

  if (templateId) {
    const copied = await driveFetch<{ id: string; webViewLink?: string }>(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        templateId
      )}/copy?supportsAllDrives=true&fields=id,name,webViewLink`,
      token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: sepTitle,
          parents: [folderId],
        }),
      }
    );
    spreadsheetId = copied.id;
    spreadsheetUrl =
      copied.webViewLink || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  } else {
    const sheetRes = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        properties: { title: sepTitle },
        sheets: [
          { properties: { title: "Weekly KPI" } },
          { properties: { title: "Task Tracker" } },
          { properties: { title: "Keyword Tracker" } },
          { properties: { title: "MoM Deliverables" } },
          { properties: { title: "Client Overview" } },
        ],
      }),
      cache: "no-store",
    });
    const sheetJson = (await sheetRes.json().catch(() => ({}))) as {
      spreadsheetId?: string;
      spreadsheetUrl?: string;
      error?: { message?: string };
    };
    if (!sheetRes.ok || !sheetJson.spreadsheetId) {
      throw new Error(
        `Google Sheets create failed (${sheetRes.status}): ${sheetJson.error?.message || "Could not create SEP spreadsheet"}`
      );
    }
    spreadsheetId = sheetJson.spreadsheetId;
    spreadsheetUrl =
      sheetJson.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    // Seed clean starter headers so live sync & parser work immediately.
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          valueInputOption: "USER_ENTERED",
          data: [
            {
              range: "'Weekly KPI'!A1:C8",
              values: [
                ["Metric", "Previous Period", "Current Period"],
                ["KPI", "Baseline", "Latest"],
                ["Organic Clicks", 0, 0],
                ["Organic Impressions", 0, 0],
                ["Average CTR", 0, 0],
                ["Average Position", 0, 0],
                ["Non-Branded Clicks", 0, 0],
                ["AI / LLM Citations", 0, 0],
              ],
            },
            {
              range: "'Task Tracker'!A1:E2",
              values: [
                ["Tasks", "Category", "Obbserv Status", "Client Status", "ETA"],
                ["Initial Technical & SEP Setup", "Technical", "In progress", "Shared with client", new Date().toISOString().slice(0, 10)],
              ],
            },
            {
              range: "'Keyword Tracker'!A1:E1",
              values: [["Keywords", "Page Type", "Search Volume", "Target URL", "Current Rank"]],
            },
            {
              range: "'MoM Deliverables'!A1:E1",
              values: [["Service", "Deliverable", "Planned", "Delivered", "Owner"]],
            },
            {
              range: "'Client Overview'!A1:B5",
              values: [
                ["Client Name", cleanName],
                ["Primary Domain", params.domain || ""],
                ["Drive Folder", folderUrl],
                ["SEP Created At", new Date().toISOString()],
                ["Managed By", identity],
              ],
            },
          ],
        }),
        cache: "no-store",
      }
    );

    await moveDriveFileToFolder(token, spreadsheetId, folderId);
  }

  // 3. Persist mapping for existing clients immediately.
  if (params.clientId) {
    const existingMapping = config.mappings[params.clientId];
    config.mappings[params.clientId] = {
      ...existingMapping,
      clientId: params.clientId,
      spreadsheetId,
      spreadsheetUrl,
      driveFolderId: folderId,
      driveFolderUrl: folderUrl,
      range: existingMapping?.range || "Weekly KPI!A1:Z1000",
      lastSheetTitle: sepTitle,
    };
    await writeGoogleSheetsConfig(config);

    const existingClient = await getClient(params.clientId);
    if (existingClient) {
      await updateClient(params.clientId, {
        dataSources: {
          ga4: existingClient.dataSources?.ga4 ?? null,
          gsc: existingClient.dataSources?.gsc ?? null,
          sheet: sepTitle,
          sheetId: spreadsheetId,
          sheetUrl: spreadsheetUrl,
          driveFolderId: folderId,
          driveFolderUrl: folderUrl,
        },
      });
    }
  }

  return {
    folderId,
    folderUrl,
    spreadsheetId,
    spreadsheetUrl,
    title: sepTitle,
    authMode,
    identity,
  };
}

/**
 * Custom & Predefined Scope Task Detector
 *
 * Scans connected data sources (live Google Sheet tabs, synced SEP/Task Tracker
 * snapshots, and files inside the client's Google Drive folder) to detect
 * completion counts, statuses, live URLs, and supporting documents for both
 * predefined and custom Monthly Scope tasks.
 */
import { listClientFolderFiles, type DriveFileSummary } from "./googleDriveLive";
import { fetchAllTabsAsMatrices, readGoogleSheetsConfig } from "./googleSheetsLive";
import { readOpsState } from "./opsStore";
import type { ScopePlanItem, ScopeStatus } from "./scopeMaster";
import { readScopeStore } from "./scopeStore";
import { getClient } from "./store";

export interface DetectedDocRef {
  name: string;
  url: string;
  kind: string;
}

export interface ScopeTaskDetection {
  itemId: string;
  activityName: string;
  matchedSource: string;
  detectedPlanned: number | null;
  detectedCompleted: number | null;
  detectedStatus: ScopeStatus | null;
  detectedUrls: string[];
  matchedDocs: DetectedDocRef[];
  snippet: string;
  confidence: "high" | "medium";
}

export interface SheetTabMatrixInput {
  sourceLabel: string;
  tabName: string;
  matrix: string[][];
}

export interface MomDeliverableInput {
  service: string;
  category: string;
  plannedQty: number | null;
  deliveredQty: number;
  notes?: string;
}

export interface ImplementationInput {
  recommendation: string;
  category: string;
  status: string;
}

const STOP_WORDS = new Set([
  "and",
  "the",
  "for",
  "with",
  "items",
  "item",
  "tasks",
  "task",
  "monthly",
  "custom",
  "built",
  "live",
  "updates",
  "update",
]);

function toNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function normalizeStatus(raw: string | undefined): ScopeStatus | null {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return null;
  if (/(completed|done|live|published|verified|implemented)/.test(s)) return "Completed";
  if (/(awaiting|approval|pending review|client review)/.test(s)) return "Awaiting Approval";
  if (/(blocked|hold|stuck)/.test(s)) return "Blocked";
  if (/(in progress|ongoing|working|active|shared)/.test(s)) return "In Progress";
  if (/(not started|todo|queued)/.test(s)) return "Not Started";
  return null;
}

function extractUrls(cells: string[]): string[] {
  const urls: string[] = [];
  for (const c of cells) {
    const matches = c.match(/https?:\/\/[^\s,)]+/gi);
    if (matches) {
      for (const m of matches) {
        if (!urls.includes(m)) urls.push(m);
      }
    }
  }
  return urls.slice(0, 10);
}

export function buildTaskSearchPhrases(
  item: Pick<ScopePlanItem, "activityName" | "sourceMatchKeywords" | "category">
): string[] {
  const phrases: string[] = [];
  const push = (s: string) => {
    const clean = s.trim().toLowerCase();
    if (clean.length >= 2 && !phrases.includes(clean)) phrases.push(clean);
  };

  push(item.activityName);
  if (item.sourceMatchKeywords) {
    for (const part of item.sourceMatchKeywords.split(/[,;\n]+/)) {
      push(part);
    }
  }

  const lower = item.activityName.toLowerCase();
  if (/\bguest post|\bgp\b/.test(lower)) {
    push("guest post");
    push("gp");
  }
  if (/backlink/.test(lower)) {
    push("backlink");
    push("contextual link");
  }
  if (/\bscb\b/.test(lower)) {
    push("scb");
  }
  if (/reddit/.test(lower)) {
    push("reddit");
  }
  if (/content strategy/.test(lower)) {
    push("content strategy");
    push("content lineup");
  }
  if (/editorial pr|digital pr|\bprs?\b/.test(lower)) {
    push("editorial pr");
    push("digital pr");
    push("pr");
  }

  return phrases;
}

function scoreTextMatch(
  text: string,
  phrases: string[],
  tokens: string[]
): number {
  const lower = text.toLowerCase();
  if (!lower.trim()) return 0;

  for (const p of phrases) {
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = p.length <= 3 ? new RegExp(`\\b${escaped}\\b`, "i") : new RegExp(escaped, "i");
    if (re.test(lower)) return 3;
  }

  if (tokens.length >= 2) {
    const hits = tokens.filter((t) => lower.includes(t)).length;
    if (hits >= Math.min(2, tokens.length)) return 2;
  } else if (tokens.length === 1 && tokens[0].length >= 3 && lower.includes(tokens[0])) {
    return 2;
  }

  return 0;
}

function findHeaderColumns(matrix: string[][]) {
  for (let r = 0; r < Math.min(matrix.length, 6); r++) {
    const row = matrix[r] ?? [];
    const headers = row.map((c) => c.trim().toLowerCase());
    const nameCol = headers.findIndex((h) =>
      /(task|activity|deliverable|service|item|metric|topic|title|name)/.test(h)
    );
    const plannedCol = headers.findIndex((h) =>
      /(planned|target|scope|contracted|goal|qty)/.test(h)
    );
    const completedCol = headers.findIndex((h) =>
      /(completed|delivered|actual|live|done|built|published|current)/.test(h)
    );
    const statusCol = headers.findIndex((h) => /status|state|stage/.test(h));
    const urlCol = headers.findIndex((h) => /(url|link|doc|sheet|proof)/.test(h));

    if (nameCol >= 0 || statusCol >= 0 || completedCol >= 0) {
      return {
        headerRow: r,
        nameCol,
        plannedCol,
        completedCol,
        statusCol,
        urlCol,
      };
    }
  }
  return null;
}

/**
 * Pure matching engine across live sheet tabs, synced SEP deliverables,
 * implementation items, and client Drive folder files.
 */
export function matchTasksAgainstDataSources(
  items: ScopePlanItem[],
  sources: {
    sheetTabs?: SheetTabMatrixInput[];
    momDeliverables?: MomDeliverableInput[];
    implementations?: ImplementationInput[];
    driveFiles?: DriveFileSummary[];
  }
): ScopeTaskDetection[] {
  const detections: ScopeTaskDetection[] = [];

  for (const item of items) {
    if (item.status === "Not Applicable") continue;

    const phrases = buildTaskSearchPhrases(item);
    const tokens = Array.from(
      new Set(
        phrases
          .join(" ")
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
      )
    );

    let bestSource = "";
    let bestScore = 0;
    let detectedPlanned: number | null = null;
    let detectedCompleted: number | null = null;
    let detectedStatus: ScopeStatus | null = null;
    let detectedUrls: string[] = [];
    let snippet = "";

    // 1. Scan connected Google Sheet tabs
    for (const tab of sources.sheetTabs ?? []) {
      const cols = findHeaderColumns(tab.matrix);
      const tabTitleScore = scoreTextMatch(tab.tabName, phrases, tokens);

      // Case A: The tab itself is dedicated to this task (e.g. "SCB Updates", "Guest Posts", "Reddit")
      if (tabTitleScore >= 2 && tab.matrix.length >= 2) {
        const startRow = cols ? cols.headerRow + 1 : 1;
        let totalRows = 0;
        let doneRows = 0;
        const tabUrls: string[] = [];
        for (let r = startRow; r < tab.matrix.length; r++) {
          const row = tab.matrix[r] ?? [];
          const nonEmpty = row.some((c) => c.trim().length > 0);
          if (!nonEmpty) continue;
          totalRows++;
          const st = cols && cols.statusCol >= 0 ? normalizeStatus(row[cols.statusCol]) : null;
          const rowUrls = extractUrls(row);
          tabUrls.push(...rowUrls);
          if (st === "Completed" || (!st && rowUrls.length > 0)) {
            doneRows++;
          }
        }
        if (totalRows > 0 && tabTitleScore >= bestScore) {
          bestScore = tabTitleScore;
          bestSource = `${tab.sourceLabel} · ${tab.tabName}`;
          detectedPlanned = totalRows;
          detectedCompleted = doneRows;
          detectedStatus =
            doneRows >= totalRows
              ? "Completed"
              : doneRows > 0
                ? "In Progress"
                : "Not Started";
          detectedUrls = Array.from(new Set(tabUrls)).slice(0, 10);
          snippet = `Matched dedicated tab "${tab.tabName}" (${doneRows}/${totalRows} completed/live rows)`;
        }
      }

      // Case B: Row-level match inside tracker tabs (Task Tracker, MoM Deliverables, Custom tabs)
      const startRow = cols ? cols.headerRow + 1 : 0;
      let matchingRowCount = 0;
      let matchingDoneRowCount = 0;
      const rowUrlsAcc: string[] = [];

      for (let r = startRow; r < tab.matrix.length; r++) {
        const row = tab.matrix[r] ?? [];
        const labelText =
          cols && cols.nameCol >= 0 ? row[cols.nameCol] || "" : row.slice(0, 3).join(" ");
        const matchScore = scoreTextMatch(labelText, phrases, tokens);
        if (matchScore === 0) continue;

        matchingRowCount++;
        const rowPlanned = cols && cols.plannedCol >= 0 ? toNumber(row[cols.plannedCol]) : null;
        const rowCompleted =
          cols && cols.completedCol >= 0 ? toNumber(row[cols.completedCol]) : null;
        const rowStatus = cols && cols.statusCol >= 0 ? normalizeStatus(row[cols.statusCol]) : null;
        const urls = extractUrls(row);
        rowUrlsAcc.push(...urls);
        if (rowStatus === "Completed" || urls.length > 0) matchingDoneRowCount++;

        if (matchScore > bestScore || (matchScore === bestScore && rowCompleted !== null)) {
          bestScore = matchScore;
          bestSource = `${tab.sourceLabel} · ${tab.tabName} (row ${r + 1})`;
          detectedPlanned = rowPlanned ?? detectedPlanned;
          detectedCompleted = rowCompleted ?? detectedCompleted;
          detectedStatus = rowStatus ?? detectedStatus;
          detectedUrls = Array.from(new Set([...detectedUrls, ...urls])).slice(0, 10);
          snippet = row.filter(Boolean).slice(0, 5).join(" | ").slice(0, 160);
        }
      }

      // If multiple rows matched without explicit numeric completed column, count completed rows
      if (matchingRowCount > 1 && detectedCompleted === null) {
        detectedCompleted = matchingDoneRowCount;
        detectedPlanned = detectedPlanned ?? matchingRowCount;
        detectedStatus =
          matchingDoneRowCount >= matchingRowCount
            ? "Completed"
            : matchingDoneRowCount > 0
              ? "In Progress"
              : detectedStatus;
        detectedUrls = Array.from(new Set([...detectedUrls, ...rowUrlsAcc])).slice(0, 10);
      }
    }

    // 2. Scan synced MoM deliverables from opsStore
    for (const d of sources.momDeliverables ?? []) {
      const score = scoreTextMatch(`${d.service} ${d.category} ${d.notes ?? ""}`, phrases, tokens);
      if (score > bestScore && score >= 2) {
        bestScore = score;
        bestSource = `Synced SEP MoM · ${d.category || d.service}`;
        detectedPlanned = d.plannedQty;
        detectedCompleted = d.deliveredQty;
        detectedStatus =
          d.plannedQty && d.deliveredQty >= d.plannedQty
            ? "Completed"
            : d.deliveredQty > 0
              ? "In Progress"
              : "Not Started";
        snippet = `${d.category}: ${d.deliveredQty}/${d.plannedQty ?? "N/A"} delivered`;
      }
    }

    // 3. Scan implementation register items from opsStore
    if (bestScore === 0) {
      const matchedImps = (sources.implementations ?? []).filter(
        (imp) => scoreTextMatch(`${imp.recommendation} ${imp.category}`, phrases, tokens) >= 2
      );
      if (matchedImps.length > 0) {
        const done = matchedImps.filter((i) =>
          /verified|implemented|completed/i.test(i.status)
        ).length;
        bestScore = 2;
        bestSource = "Task / Implementation Register";
        detectedCompleted = done;
        detectedStatus =
          done >= matchedImps.length
            ? "Completed"
            : done > 0
              ? "In Progress"
              : normalizeStatus(matchedImps[0].status) ?? "In Progress";
        snippet = `${matchedImps.length} matching tracker task(s): ${matchedImps[0].recommendation}`;
      }
    }

    // 4. Match relevant documents/sheets inside the client's Google Drive folder
    const matchedDocs: DetectedDocRef[] = [];
    for (const file of sources.driveFiles ?? []) {
      if (scoreTextMatch(file.name, phrases, tokens) >= 2) {
        matchedDocs.push({
          name: file.name,
          url: file.webViewLink,
          kind: file.kindLabel,
        });
      }
    }

    if (bestScore > 0 || matchedDocs.length > 0) {
      detections.push({
        itemId: item.id,
        activityName: item.activityName,
        matchedSource:
          bestSource ||
          (matchedDocs[0] ? `Drive Folder · ${matchedDocs[0].name}` : "Connected Source"),
        detectedPlanned,
        detectedCompleted,
        detectedStatus,
        detectedUrls,
        matchedDocs,
        snippet:
          snippet ||
          (matchedDocs.length > 0
            ? `Found ${matchedDocs.length} relevant document(s) in client Drive folder.`
            : ""),
        confidence: bestScore >= 3 ? "high" : "medium",
      });
    }
  }

  return detections;
}

export async function detectScopeTasksFromSources(params: {
  clientId: string;
  period: string;
  cookieRaw?: string | null;
}): Promise<{
  detections: ScopeTaskDetection[];
  scannedSources: string[];
}> {
  const [scopeStore, ops, sheetsCfg, client] = await Promise.all([
    readScopeStore(),
    readOpsState(),
    readGoogleSheetsConfig(),
    getClient(params.clientId),
  ]);

  const items = scopeStore.items.filter(
    (i) =>
      i.clientId === params.clientId &&
      (params.period === "all" || i.period === params.period)
  );

  const scannedSources: string[] = [];
  const sheetTabs: SheetTabMatrixInput[] = [];
  let driveFiles: DriveFileSummary[] = [];

  const mapping = sheetsCfg.mappings[params.clientId];
  const spreadsheetId = client?.dataSources?.sheetId || mapping?.spreadsheetId || "";
  const folderId = client?.dataSources?.driveFolderId || mapping?.driveFolderId || "";

  if (spreadsheetId) {
    try {
      const fetched = await fetchAllTabsAsMatrices(
        spreadsheetId,
        mapping?.range,
        params.cookieRaw
      );
      scannedSources.push(`Google Sheet: ${fetched.title} (${fetched.tabs.length} tabs)`);
      for (const tabName of fetched.tabs) {
        const matrix = fetched.sheetsData[tabName];
        if (matrix) {
          sheetTabs.push({
            sourceLabel: "Google Sheet",
            tabName,
            matrix,
          });
        }
      }
    } catch {
      // Live sheet unavailable (e.g. OAuth not connected); fall back cleanly to synced sources.
    }
  }

  if (folderId) {
    try {
      const folderRes = await listClientFolderFiles({
        cookieRaw: params.cookieRaw,
        folderId,
      });
      driveFiles = folderRes.files;
      scannedSources.push(`Drive Folder (${driveFiles.length} files)`);
    } catch {
      // Drive folder unavailable; skip gracefully.
    }
  }

  const rawMom = ops.momDeliverablesByClient[params.clientId] ?? [];
  const momDeliverables: MomDeliverableInput[] = rawMom.map((m) => ({
    service: "",
    category: m.task,
    plannedQty: m.totalNo,
    deliveredQty: m.delivered ?? 0,
    notes: m.remarks,
  }));
  if (momDeliverables.length > 0) {
    scannedSources.push(`Synced SEP MoM (${momDeliverables.length} rows)`);
  }

  const implementations = ops.implementationByClient[params.clientId] ?? [];
  if (implementations.length > 0) {
    scannedSources.push(`Implementation Register (${implementations.length} tasks)`);
  }

  const detections = matchTasksAgainstDataSources(items, {
    sheetTabs,
    momDeliverables,
    implementations,
    driveFiles,
  });

  return { detections, scannedSources };
}

/**
 * Blueprint v1.1 Master SEP & MOM Deliverables Ingestion Engine
 * Read-only ingestion with snapshot metadata, duplicate/row-change checks,
 * VIP Shaadi 25-tab SEP pattern matching, and custom column-mapping support.
 */
import * as XLSX from "xlsx";
import { createHash } from "crypto";
import type { ImplementationStatus, ResponsibleParty } from "./blueprintHealth";

export interface MomDeliverableRow {
  srNo: string;
  task: string;
  totalNo: number | null;
  delivered: number | null;
  difference: number | null;
  remarks: string;
}

export interface SepTaskRow {
  task: string;
  category: string;
  assignedOn: string;
  eta: string;
  deliveryDate: string;
  obbservStatus: string;
  brandStatus: ImplementationStatus | string;
  responsibleParty: ResponsibleParty;
  owner: string;
  remarks: string;
}

export interface SepKeywordRow {
  keyword: string;
  pageType: "Pillar" | "Blog" | "Category" | "Other";
  targetUrl?: string;
  searchVolume: number | null;
  currentRank: string | number | null;
  previousRank?: string | number | null;
}

export interface SepBrandInfo {
  brandName?: string;
  domain?: string;
  obbservPocs: string[];
  brandPocs: string[];
  toolAccessNotes: string[];
}

export interface SepSnapshotSummary {
  id: string;
  clientId: string;
  fileName: string;
  contentHash: string;
  isDuplicateOfSnapshotId?: string;
  importedAt: string;
  sheetNames: string[];
  brandInfo: SepBrandInfo;
  momDeliverables: MomDeliverableRow[];
  tasks: SepTaskRow[];
  keywords: SepKeywordRow[];
  customMappedPreview?: Record<string, string | number | null>[];
  warnings: string[];
}

export interface SepColumnMapping {
  sheetName: string;
  taskColumn?: string;
  totalColumn?: string;
  deliveredColumn?: string;
  remarksColumn?: string;
  keywordColumn?: string;
  volumeColumn?: string;
  rankColumn?: string;
  statusColumn?: string;
}

function toNumOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(String(val).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

function toStr(val: unknown): string {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function findSheet(
  wb: XLSX.WorkBook,
  candidates: string[]
): { name: string; rows: Record<string, unknown>[] } | null {
  const lowerNames = wb.SheetNames.map((n) => ({
    orig: n,
    norm: n.toLowerCase().replace(/[^a-z0-9]/g, ""),
  }));
  for (const cand of candidates) {
    const normCand = cand.toLowerCase().replace(/[^a-z0-9]/g, "");
    const match = lowerNames.find(
      (s) => s.norm === normCand || s.norm.includes(normCand)
    );
    if (match) {
      const sheet = wb.Sheets[match.orig];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      return { name: match.orig, rows };
    }
  }
  return null;
}

function pickField(
  row: Record<string, unknown>,
  aliases: string[]
): unknown {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const normAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
    const key = keys.find(
      (k) => k.toLowerCase().replace(/[^a-z0-9]/g, "") === normAlias
    );
    if (key !== undefined && row[key] !== "") return row[key];
  }
  for (const alias of aliases) {
    const normAlias = alias.toLowerCase().replace(/[^a-z0-9]/g, "");
    const key = keys.find((k) =>
      k.toLowerCase().replace(/[^a-z0-9]/g, "").includes(normAlias)
    );
    if (key !== undefined && row[key] !== "") return row[key];
  }
  return "";
}

export function inspectWorkbookHeaders(buffer: Buffer): {
  sheetNames: string[];
  headersBySheet: Record<string, string[]>;
  sampleRowsBySheet: Record<string, Record<string, unknown>[]>;
} {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const headersBySheet: Record<string, string[]> = {};
  const sampleRowsBySheet: Record<string, Record<string, unknown>[]> = {};
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[name],
      { defval: "" }
    );
    headersBySheet[name] = rows.length > 0 ? Object.keys(rows[0]) : [];
    sampleRowsBySheet[name] = rows.slice(0, 5);
  }
  return {
    sheetNames: wb.SheetNames,
    headersBySheet,
    sampleRowsBySheet,
  };
}

export function parseSepWorkbook(params: {
  buffer: Buffer;
  fileName: string;
  clientId: string;
  existingSnapshots?: { id: string; contentHash: string }[];
  customMapping?: SepColumnMapping;
}): SepSnapshotSummary {
  const contentHash = createHash("sha256").update(params.buffer).digest("hex");
  const dup = params.existingSnapshots?.find(
    (s) => s.contentHash === contentHash
  );

  const wb = XLSX.read(params.buffer, { type: "buffer" });
  const warnings: string[] = [];

  if (dup) {
    warnings.push(
      `Identical file already uploaded (snapshot ${dup.id}). Retained read-only history without overwriting existing snapshots.`
    );
  }

  // 1. MOM Deliverables
  const momDeliverables: MomDeliverableRow[] = [];
  const momSheet = findSheet(wb, ["MOM Deliverables", "MOM", "Deliverables"]);
  if (momSheet) {
    momSheet.rows.forEach((row, idx) => {
      const task = toStr(
        pickField(row, [
          params.customMapping?.taskColumn || "",
          "Tasks",
          "Task",
          "Deliverable",
          "Activity",
        ].filter(Boolean))
      );
      if (!task) return;
      const totalNo = toNumOrNull(
        pickField(row, [
          params.customMapping?.totalColumn || "",
          "Total No.",
          "Total No",
          "Total",
          "Planned",
        ].filter(Boolean))
      );
      const delivered = toNumOrNull(
        pickField(row, [
          params.customMapping?.deliveredColumn || "",
          "Delivered",
          "Completed",
          "Done",
        ].filter(Boolean))
      );
      const explicitDiff = toNumOrNull(
        pickField(row, ["Difference", "Diff", "Pending", "Variance"])
      );
      const difference =
        explicitDiff !== null
          ? explicitDiff
          : totalNo !== null && delivered !== null
          ? totalNo - delivered
          : null;
      momDeliverables.push({
        srNo: toStr(pickField(row, ["Sr. No.", "Sr No", "Sr", "#"])) || String(idx + 1),
        task,
        totalNo,
        delivered,
        difference,
        remarks: toStr(
          pickField(row, [params.customMapping?.remarksColumn || "", "Remarks", "Notes"].filter(Boolean))
        ),
      });
    });
  } else {
    warnings.push("No 'MOM Deliverables' tab found; MOM Deliverables table empty unless mapped manually.");
  }

  // 2. Task Tracker
  const tasks: SepTaskRow[] = [];
  const taskSheet = findSheet(wb, ["Task Tracker", "Tasks", "Action Items"]);
  if (taskSheet) {
    for (const row of taskSheet.rows) {
      const task = toStr(pickField(row, ["Task", "Tasks", "Action Item", "Deliverable"]));
      if (!task) continue;
      const partyRaw = toStr(pickField(row, ["Responsible", "Party", "Dependency"])).toLowerCase();
      tasks.push({
        task,
        category: toStr(pickField(row, ["Category", "Type", "Workstream"])) || "SEO",
        assignedOn: toStr(pickField(row, ["Assigned on", "Assigned", "Start Date"])),
        eta: toStr(pickField(row, ["ETA", "Due Date", "Target Date"])),
        deliveryDate: toStr(pickField(row, ["Delivery Date", "Completed On"])),
        obbservStatus: toStr(pickField(row, ["Obbserv Status", "Agency Status", "Status"])) || "In progress",
        brandStatus: toStr(pickField(row, ["Brand Status", "Client Status"])) || "Shared with client",
        responsibleParty: partyRaw.includes("client") || partyRaw.includes("brand") ? "Client" : "Agency",
        owner: toStr(pickField(row, ["Owner", "POC", "Assignee"])),
        remarks: toStr(pickField(row, ["Remarks", "Comments", "Notes"])),
      });
    }
  }

  // 3. Pillar & Blog Keywords
  const keywords: SepKeywordRow[] = [];
  const extractKeywords = (
    candidates: string[],
    pageType: "Pillar" | "Blog"
  ) => {
    const ks = findSheet(wb, candidates);
    if (!ks) return;
    for (const row of ks.rows) {
      const kw = toStr(
        pickField(row, [params.customMapping?.keywordColumn || "", "Keyword", "Keywords", "Primary Keyword", "Query"].filter(Boolean))
      );
      if (!kw) continue;
      keywords.push({
        keyword: kw,
        pageType,
        targetUrl: toStr(pickField(row, ["URL", "Target URL", "Landing Page", "Page"])),
        searchVolume: toNumOrNull(
          pickField(row, [params.customMapping?.volumeColumn || "", "Search Volume", "Volume", "SV", "MSV"].filter(Boolean))
        ),
        currentRank: (pickField(row, [params.customMapping?.rankColumn || "", "Current Rank", "Current Position", "Rank", "Position"].filter(Boolean)) as string | number) ?? null,
        previousRank: (pickField(row, ["Previous Rank", "Prev Rank", "Baseline Rank"]) as string | number) ?? null,
      });
    }
  };
  extractKeywords(["New Pillar Page Keywords Ranking", "Pillar Keywords", "Pillar Page"], "Pillar");
  extractKeywords(["New Blog Keywords Ranking", "Blog Keywords", "Blog Ranking"], "Blog");

  // 4. Brand Information
  const brandInfo: SepBrandInfo = {
    obbservPocs: [],
    brandPocs: [],
    toolAccessNotes: [],
  };
  const brandSheet = findSheet(wb, ["Brand Information", "Brand Info", "Overview"]);
  if (brandSheet) {
    for (const row of brandSheet.rows.slice(0, 25)) {
      const vals = Object.values(row).map(toStr).filter(Boolean);
      const joined = vals.join(" | ");
      if (!joined) continue;
      const lower = joined.toLowerCase();
      if (lower.includes("obbserv") || lower.includes("am") || lower.includes("seo")) {
        brandInfo.obbservPocs.push(joined);
      } else if (lower.includes("brand") || lower.includes("client") || lower.includes("@")) {
        brandInfo.brandPocs.push(joined);
      } else if (lower.includes("gsc") || lower.includes("ga4") || lower.includes("ahrefs") || lower.includes("access")) {
        brandInfo.toolAccessNotes.push(joined);
      }
    }
  }

  // Optional custom mapped preview
  let customMappedPreview: Record<string, string | number | null>[] | undefined;
  if (params.customMapping?.sheetName && wb.Sheets[params.customMapping.sheetName]) {
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      wb.Sheets[params.customMapping.sheetName],
      { defval: "" }
    );
    customMappedPreview = raw.slice(0, 15).map((r) => ({
      task: params.customMapping?.taskColumn ? toStr(r[params.customMapping.taskColumn]) : "",
      totalNo: params.customMapping?.totalColumn ? toNumOrNull(r[params.customMapping.totalColumn]) : null,
      delivered: params.customMapping?.deliveredColumn ? toNumOrNull(r[params.customMapping.deliveredColumn]) : null,
      keyword: params.customMapping?.keywordColumn ? toStr(r[params.customMapping.keywordColumn]) : "",
      volume: params.customMapping?.volumeColumn ? toNumOrNull(r[params.customMapping.volumeColumn]) : null,
      rank: params.customMapping?.rankColumn ? toStr(r[params.customMapping.rankColumn]) : "",
    }));
  }

  return {
    id: `sep_${Date.now()}`,
    clientId: params.clientId,
    fileName: params.fileName,
    contentHash,
    isDuplicateOfSnapshotId: dup?.id,
    importedAt: new Date().toISOString(),
    sheetNames: wb.SheetNames,
    brandInfo,
    momDeliverables,
    tasks,
    keywords,
    customMappedPreview,
    warnings,
  };
}

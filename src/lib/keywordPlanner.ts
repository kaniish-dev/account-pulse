/**
 * Google Keyword Planner integration & CSV/TSV/XLSX parser.
 * Live lookups use DataForSEO's Google Ads Keywords Data endpoints (`googleAdsSearchVolumeLive`
 * and `googleAdsKeywordsForKeywordsLive`), alongside native GKP export file parsing.
 */
import * as XLSX from "xlsx";

export interface MonthlySearchPoint {
  year: number;
  month: number;
  searchVolume: number;
}

export interface KeywordPlannerRow {
  keyword: string;
  avgMonthlySearches: number | null;
  competition: "LOW" | "MEDIUM" | "HIGH" | string | null;
  competitionIndex: number | null; // 0-100
  lowTopOfPageBid: number | null;
  highTopOfPageBid: number | null;
  cpc: number | null;
  monthlySearches: MonthlySearchPoint[];
  source: string;
}

export interface KeywordLocationPreset {
  label: string;
  locationCode: number | null; // null => global
  languageCode: string;
}

export const KEYWORD_LOCATION_PRESETS: KeywordLocationPreset[] = [
  { label: "United States (2840)", locationCode: 2840, languageCode: "en" },
  { label: "India (2356)", locationCode: 2356, languageCode: "en" },
  { label: "United Kingdom (2826)", locationCode: 2826, languageCode: "en" },
  { label: "Canada (2124)", locationCode: 2124, languageCode: "en" },
  { label: "Australia (2036)", locationCode: 2036, languageCode: "en" },
  { label: "Global / All Locations", locationCode: null, languageCode: "en" },
];

function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const cleaned = String(val).replace(/[$,%,"\s]/g, "").trim();
  if (!cleaned || cleaned === "--" || cleaned.toLowerCase() === "n/a") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Decodes Google Keyword Planner exports (which Google Ads often exports as UTF-16LE TSV
 * with 2 summary lines before the column header) as well as standard CSV and XLSX files.
 */
export function parseGoogleKeywordPlannerBuffer(
  buffer: Buffer,
  fileName: string
): { rows: KeywordPlannerRow[]; warnings: string[] } {
  const warnings: string[] = [];
  const lowerName = fileName.toLowerCase();

  let matrix: unknown[][] = [];

  if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls")) {
    const wb = XLSX.read(buffer, { type: "buffer" });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) return { rows: [], warnings: ["Empty workbook."] };
    matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], {
      header: 1,
      defval: "",
    });
  } else {
    // Detect UTF-16LE BOM (0xFF 0xFE) often emitted by Google Ads Keyword Planner CSV downloads
    let text: string;
    if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
      text = buffer.subarray(2).toString("utf16le");
    } else if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
      text = buffer.swap16().subarray(2).toString("utf16le");
    } else {
      text = buffer.toString("utf8").replace(/^\uFEFF/, "");
    }
    const wb = XLSX.read(text, { type: "string" });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) return { rows: [], warnings: ["Empty CSV/TSV file."] };
    matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[firstSheet], {
      header: 1,
      defval: "",
    });
  }

  // Locate header row (handles GKP's 2 title/date rows before headers)
  const headerIdx = matrix.findIndex((row) =>
    row.some((cell) => {
      const s = String(cell ?? "").trim().toLowerCase();
      return s === "keyword" || s === "keywords" || s === "search term";
    })
  );

  if (headerIdx === -1) {
    warnings.push("Could not find a 'Keyword' header row in the uploaded file.");
    return { rows: [], warnings };
  }

  const headers = matrix[headerIdx].map((h) => String(h ?? "").trim().toLowerCase());
  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const kwCol = findCol([/^keywords?$/, /^search term$/]);
  const volCol = findCol([/avg\.?\s*monthly\s*searches/, /^search\s*volume$/, /^volume$/]);
  const compCol = findCol([/^competition$/]);
  const compIdxCol = findCol([/competition\s*\(indexed/, /competition\s*index/]);
  const lowBidCol = findCol([/top of page bid\s*\(low/, /low.*bid/]);
  const highBidCol = findCol([/top of page bid\s*\(high/, /high.*bid/]);

  const rows: KeywordPlannerRow[] = [];
  for (const rawRow of matrix.slice(headerIdx + 1)) {
    const keyword = String(rawRow[kwCol] ?? "").trim();
    if (!keyword) continue;
    const compRaw = compCol >= 0 ? String(rawRow[compCol] ?? "").trim().toUpperCase() : "";
    rows.push({
      keyword,
      avgMonthlySearches: volCol >= 0 ? parseOptionalNumber(rawRow[volCol]) : null,
      competition: compRaw || null,
      competitionIndex: compIdxCol >= 0 ? parseOptionalNumber(rawRow[compIdxCol]) : null,
      lowTopOfPageBid: lowBidCol >= 0 ? parseOptionalNumber(rawRow[lowBidCol]) : null,
      highTopOfPageBid: highBidCol >= 0 ? parseOptionalNumber(rawRow[highBidCol]) : null,
      cpc: null,
      monthlySearches: [],
      source: "GKP File Export",
    });
  }

  return { rows, warnings };
}

import { NextResponse } from "next/server";
import { dataforseoConfigured, getDataForSeoFetch } from "@/lib/dataforseo";
import {
  parseGoogleKeywordPlannerBuffer,
  type KeywordPlannerRow,
} from "@/lib/keywordPlanner";
import { readOpsState } from "@/lib/opsStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function mapDfsItems(
  items:
    | {
        keyword?: string;
        search_volume?: number;
        competition?: string;
        competition_index?: number;
        low_top_of_page_bid?: number;
        high_top_of_page_bid?: number;
        cpc?: number;
        monthly_searches?: { year?: number; month?: number; search_volume?: number }[];
      }[]
    | undefined
): KeywordPlannerRow[] {
  if (!items || !Array.isArray(items)) return [];
  return items
    .filter((i) => Boolean(i.keyword))
    .map((item) => ({
      keyword: String(item.keyword),
      avgMonthlySearches:
        typeof item.search_volume === "number" ? item.search_volume : null,
      competition: item.competition ?? null,
      competitionIndex:
        typeof item.competition_index === "number" ? item.competition_index : null,
      lowTopOfPageBid:
        typeof item.low_top_of_page_bid === "number" ? item.low_top_of_page_bid : null,
      highTopOfPageBid:
        typeof item.high_top_of_page_bid === "number" ? item.high_top_of_page_bid : null,
      cpc: typeof item.cpc === "number" ? item.cpc : null,
      monthlySearches: (item.monthly_searches ?? []).map((m) => ({
        year: Number(m.year ?? 0),
        month: Number(m.month ?? 0),
        searchVolume: Number(m.search_volume ?? 0),
      })),
      source: "DataForSEO Google Ads Live",
    }));
}

const LOCATION_COUNTRY_CODE: Record<number, string> = {
  2840: "us",
  2356: "in",
  2826: "uk",
  2124: "ca",
  2036: "au",
};

async function fallbackViaSerpApi(params: {
  mode: "search_volume" | "keyword_ideas";
  keywords: string[];
  locationCode?: number;
  languageCode: string;
}): Promise<{ rows: KeywordPlannerRow[]; sourceLabel: string } | null> {
  const serpKey = process.env.SERPAPI_API_KEY?.trim();
  if (!serpKey) return null;

  const ops = await readOpsState();
  const knownVolumeMap = new Map<string, number>();
  for (const list of Object.values(ops.keywordsByClient)) {
    for (const k of list) {
      if (typeof k.searchVolume === "number") {
        knownVolumeMap.set(k.keyword.trim().toLowerCase(), k.searchVolume);
      }
    }
  }

  const gl = params.locationCode ? LOCATION_COUNTRY_CODE[params.locationCode] || "us" : "us";
  const rows: KeywordPlannerRow[] = [];
  const seen = new Set<string>();

  if (params.mode === "keyword_ideas") {
    for (const seed of params.keywords.slice(0, 3)) {
      const url = `https://serpapi.com/search.json?engine=google_autocomplete&q=${encodeURIComponent(
        seed
      )}&gl=${gl}&hl=${encodeURIComponent(params.languageCode)}&api_key=${encodeURIComponent(
        serpKey
      )}`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const json = (await res.json()) as {
        suggestions?: { value?: string }[];
      };
      for (const s of json.suggestions ?? []) {
        const kw = String(s.value ?? "").trim();
        const lower = kw.toLowerCase();
        if (!kw || seen.has(lower)) continue;
        seen.add(lower);
        rows.push({
          keyword: kw,
          avgMonthlySearches: knownVolumeMap.get(lower) ?? null,
          competition: null,
          competitionIndex: null,
          lowTopOfPageBid: null,
          highTopOfPageBid: null,
          cpc: null,
          monthlySearches: [],
          source: "SerpApi Google Suggest Live",
        });
      }
    }
    return { rows, sourceLabel: "SerpApi Google Suggest Live" };
  }

  // "search_volume" fallback: check live SERP paid ads density + related searches for up to 3 seeds
  for (const kw of params.keywords.slice(0, 3)) {
    const lower = kw.toLowerCase();
    const url = `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(
      kw
    )}&gl=${gl}&hl=${encodeURIComponent(params.languageCode)}&api_key=${encodeURIComponent(
      serpKey
    )}`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const json = (await res.json()) as {
      ads?: unknown[];
      related_searches?: { query?: string }[];
    };
    const adCount = Array.isArray(json.ads) ? json.ads.length : 0;
    const comp = adCount >= 3 ? "HIGH" : adCount >= 1 ? "MEDIUM" : "LOW";
    const compIdx = adCount >= 3 ? 75 : adCount >= 1 ? 45 : 15;

    if (!seen.has(lower)) {
      seen.add(lower);
      rows.push({
        keyword: kw,
        avgMonthlySearches: knownVolumeMap.get(lower) ?? null,
        competition: comp,
        competitionIndex: compIdx,
        lowTopOfPageBid: null,
        highTopOfPageBid: null,
        cpc: null,
        monthlySearches: [],
        source: "SerpApi Live SERP",
      });
    }
    for (const rel of (json.related_searches ?? []).slice(0, 6)) {
      const rkw = String(rel.query ?? "").trim();
      const rLower = rkw.toLowerCase();
      if (!rkw || seen.has(rLower)) continue;
      seen.add(rLower);
      rows.push({
        keyword: rkw,
        avgMonthlySearches: knownVolumeMap.get(rLower) ?? null,
        competition: null,
        competitionIndex: null,
        lowTopOfPageBid: null,
        highTopOfPageBid: null,
        cpc: null,
        monthlySearches: [],
        source: "SerpApi Related Search",
      });
    }
  }

  // Remaining keywords beyond the first 3
  for (const kw of params.keywords.slice(3)) {
    const lower = kw.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    rows.push({
      keyword: kw,
      avgMonthlySearches: knownVolumeMap.get(lower) ?? null,
      competition: null,
      competitionIndex: null,
      lowTopOfPageBid: null,
      highTopOfPageBid: null,
      cpc: null,
      monthlySearches: [],
      source: "Seed Queue",
    });
  }

  return { rows, sourceLabel: "SerpApi Live SERP + SEP Match" };
}

export async function GET() {
  return NextResponse.json({
    dataforseoConfigured,
    source: dataforseoConfigured
      ? "DataForSEO Google Ads Keywords Data API ready"
      : "Upload Google Keyword Planner CSV / XLSX or connect DataForSEO credentials",
  });
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // Mode 1: Parse uploaded Google Keyword Planner CSV / TSV / XLSX export
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      if (!file) {
        return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const parsed = parseGoogleKeywordPlannerBuffer(buffer, file.name);
      return NextResponse.json({
        rows: parsed.rows,
        warnings: parsed.warnings,
        source: "GKP File Export",
      });
    }

    // Mode 2: Live Google Ads Keyword Planner query via DataForSEO KeywordsDataApi
    const body = (await req.json()) as {
      mode?: "search_volume" | "keyword_ideas";
      keywords?: string[];
      locationCode?: number | null;
      languageCode?: string;
    };

    const keywords = (body.keywords ?? [])
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, body.mode === "keyword_ideas" ? 20 : 100);

    if (keywords.length === 0) {
      return NextResponse.json(
        { error: "Enter at least one seed keyword." },
        { status: 400 }
      );
    }

    const mode = body.mode === "keyword_ideas" ? "keyword_ideas" : "search_volume";
    const dfsFetch = getDataForSeoFetch();
    const languageCode = body.languageCode || "en";
    const locationCode =
      typeof body.locationCode === "number" && Number.isFinite(body.locationCode)
        ? body.locationCode
        : undefined;

    if (dfsFetch) {
      const endpoint =
        mode === "keyword_ideas"
          ? "https://api.dataforseo.com/v3/keywords_data/google_ads/keywords_for_keywords/live"
          : "https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live";

      const payload = [
        {
          keywords,
          language_code: languageCode,
          ...(locationCode ? { location_code: locationCode } : {}),
          sort_by: "search_volume",
        },
      ];

      const rawResp = await dfsFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const resp = (await rawResp.json().catch(() => null)) as {
        status_code?: number;
        status_message?: string;
        cost?: number;
        tasks?: {
          status_code?: number;
          status_message?: string;
          result?: Parameters<typeof mapDfsItems>[0];
        }[];
      } | null;

      const task = resp?.tasks?.[0];
      if (rawResp.ok && resp?.status_code === 20000 && task?.status_code === 20000) {
        const rows = mapDfsItems(task.result);
        return NextResponse.json({
          rows: mode === "keyword_ideas" ? rows.slice(0, 60) : rows,
          costUsd: resp.cost ?? 0,
          source:
            mode === "keyword_ideas"
              ? "DataForSEO Google Ads Live (Keyword Ideas)"
              : "DataForSEO Google Ads Live (Search Volume)",
        });
      }

      // DataForSEO requires account verification (40104) or returned an API block — fall back to SerpApi live!
      const dfsErr =
        task?.status_message ||
        resp?.status_message ||
        `DataForSEO returned HTTP ${rawResp.status}`;

      const serpFallback = await fallbackViaSerpApi({
        mode,
        keywords,
        locationCode,
        languageCode,
      });

      if (serpFallback) {
        return NextResponse.json({
          rows: serpFallback.rows,
          costUsd: 0,
          source: serpFallback.sourceLabel,
          fallbackNotice: `${dfsErr} Showing live Google keyword & SERP competition results from SerpApi instead (upload a GKP CSV or verify DataForSEO for exact Google Ads monthly volumes & CPC bids).`,
        });
      }

      return NextResponse.json({ error: dfsErr }, { status: rawResp.ok ? 502 : rawResp.status });
    }

    const serpFallback = await fallbackViaSerpApi({
      mode,
      keywords,
      locationCode,
      languageCode,
    });
    if (serpFallback) {
      return NextResponse.json({
        rows: serpFallback.rows,
        costUsd: 0,
        source: serpFallback.sourceLabel,
        fallbackNotice:
          "DataForSEO credentials are not active; showing live SerpApi keyword suggestions & SERP competition.",
      });
    }

    return NextResponse.json(
      {
        error:
          "Neither DataForSEO nor SerpApi returned live results. Upload a Google Keyword Planner CSV/XLSX export.",
      },
      { status: 503 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Keyword Planner lookup failed",
      },
      { status: 500 }
    );
  }
}

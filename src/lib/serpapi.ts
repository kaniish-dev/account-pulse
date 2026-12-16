export interface SerpOrganicItem {
  position: number;
  title: string;
  link: string;
  domain: string;
  snippet: string;
}

export interface SerpFeatures {
  aiOverview: boolean;
  localPack: boolean;
  featuredSnippet: boolean;
  knowledgeGraph: boolean;
}

export interface SerpSearchResult {
  query: string;
  domain: string | null;
  domainPosition: number | null;
  totalResults: number | null;
  features: SerpFeatures;
  organicResults: SerpOrganicItem[];
  googleUrl: string | null;
}

function getApiKey(): string | null {
  const key = process.env.SERPAPI_API_KEY?.trim();
  return key || null;
}

export const serpApiConfigured = Boolean(getApiKey());

function extractHostname(rawUrl: string): string {
  try {
    const withProto = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    return new URL(withProto).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return rawUrl.replace(/^www\./i, "").toLowerCase();
  }
}

export async function getSerpApiAccount() {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  const res = await fetch(`https://serpapi.com/account.json?api_key=${encodeURIComponent(apiKey)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`SerpApi account check failed (${res.status})`);
  const data = (await res.json()) as {
    plan_name?: string;
    searches_per_month?: number;
    this_month_usage?: number;
    total_searches_left?: number;
    account_status?: string;
    error?: string;
  };
  if (data.error) throw new Error(data.error);
  return {
    plan: data.plan_name ?? "Unknown",
    searchesPerMonth: data.searches_per_month ?? 0,
    thisMonthUsage: data.this_month_usage ?? 0,
    totalSearchesLeft: data.total_searches_left ?? 0,
    status: data.account_status ?? "Unknown",
  };
}

export async function searchGoogleSerp(params: {
  query: string;
  domain?: string;
  location?: string;
  gl?: string;
  hl?: string;
}): Promise<SerpSearchResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("SERPAPI_API_KEY is not configured.");
  }

  const query = params.query.trim();
  if (!query) {
    throw new Error("Search query is required.");
  }

  const url = new URL("https://serpapi.com/search.json");
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", query);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("num", "10");
  if (params.location?.trim()) url.searchParams.set("location", params.location.trim());
  if (params.gl?.trim()) url.searchParams.set("gl", params.gl.trim().toLowerCase());
  if (params.hl?.trim()) url.searchParams.set("hl", params.hl.trim().toLowerCase());

  const res = await fetch(url.toString(), { cache: "no-store" });
  const raw = (await res.json()) as {
    error?: string;
    search_metadata?: { google_url?: string };
    search_information?: { total_results?: number };
    ai_overview?: unknown;
    local_results?: unknown;
    local_map?: unknown;
    answer_box?: unknown;
    knowledge_graph?: unknown;
    organic_results?: Array<{
      position?: number;
      title?: string;
      link?: string;
      snippet?: string;
    }>;
  };

  if (!res.ok || raw.error) {
    throw new Error(raw.error ?? `SerpApi request failed (${res.status})`);
  }

  const organicResults: SerpOrganicItem[] = (raw.organic_results ?? []).slice(0, 10).map((r, idx) => {
    const link = r.link ?? "";
    return {
      position: r.position ?? idx + 1,
      title: r.title ?? "Untitled result",
      link,
      domain: link ? extractHostname(link) : "",
      snippet: r.snippet ?? "",
    };
  });

  const targetDomain = params.domain?.trim() ? extractHostname(params.domain.trim()) : null;
  const matched = targetDomain
    ? organicResults.find(
        (r) => r.domain === targetDomain || r.domain.endsWith(`.${targetDomain}`)
      )
    : undefined;

  return {
    query,
    domain: targetDomain,
    domainPosition: matched ? matched.position : null,
    totalResults:
      typeof raw.search_information?.total_results === "number"
        ? raw.search_information.total_results
        : null,
    features: {
      aiOverview: Boolean(raw.ai_overview),
      localPack: Boolean(raw.local_results || raw.local_map),
      featuredSnippet: Boolean(raw.answer_box),
      knowledgeGraph: Boolean(raw.knowledge_graph),
    },
    organicResults,
    googleUrl: raw.search_metadata?.google_url ?? null,
  };
}

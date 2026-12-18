import { promises as fs } from "fs";
import { DATA_DIR, dataFilePath } from "./runtimeData";
import {
  DEFAULT_ACTIVITY_MASTER,
  computeScopeSummary,
  type ActivityMasterItem,
  type ClientProperty,
  type GeoVisibilityEntry,
  type ScopeImplementationImpact,
  type ScopePlanItem,
  type ScopeRole,
  type ScopeServiceModule,
  type ScopeSummary,
} from "./scopeMaster";

const SCOPE_FILE = dataFilePath("scope-master.json");

export interface ScopeStoreState {
  catalogue: ActivityMasterItem[];
  properties: ClientProperty[];
  items: ScopePlanItem[];
  geoVisibility: GeoVisibilityEntry[];
  implementations: ScopeImplementationImpact[];
}

function makePlanItem(params: {
  id: string;
  clientId: string;
  propertyId: string;
  activityId: string;
  service: ScopeServiceModule;
  linkedServices: ScopeServiceModule[];
  category: string;
  activityName: string;
  plannedQuantity: number;
  completedQuantity: number;
  unit: string;
  owner: string;
  notes?: string;
}): ScopePlanItem {
  const now = "2026-12-01T09:00:00.000Z";
  return {
    id: params.id,
    clientId: params.clientId,
    propertyId: params.propertyId,
    activityId: params.activityId,
    service: params.service,
    linkedServices: params.linkedServices,
    separatelyContracted: false,
    category: params.category,
    activityName: params.activityName,
    plannedQuantity: params.plannedQuantity,
    completedQuantity: params.completedQuantity,
    unit: params.unit,
    period: "2026-12",
    effectiveDate: "2026-12-01",
    cadence: "Monthly",
    owner: params.owner,
    dueDate: "2026-12-28",
    priority: "High",
    status: params.completedQuantity >= params.plannedQuantity ? "Completed" : "In Progress",
    notes: params.notes ?? "Contracted monthly client scope.",
    liveUrls: [],
    comments: [],
    history: [{ at: now, actorRole: "admin", summary: "Client-wise monthly scope configured" }],
  };
}

const CLIENT_PROPERTY_SEEDS: ClientProperty[] = [
  { id: "prop-abcoffee-web", clientId: "abcoffee", type: "Website", label: "AB Coffee Storefront", identifier: "https://abcoffee.in", modules: ["SEO", "GEO"] },
  { id: "prop-abcoffee-gmb-mum", clientId: "abcoffee", type: "GMB Location", label: "AB Coffee — Bandra Flagship", identifier: "GBP-MUM-01", city: "Mumbai", modules: ["GMB"] },
  { id: "prop-costseg-web", clientId: "costseg", type: "Website", label: "Cost Segregation Portal", identifier: "https://costseg.example", modules: ["SEO", "GEO"] },
  { id: "prop-happyco-web", clientId: "happyco", type: "Website", label: "Happy Co. Store", identifier: "https://happyco.example", modules: ["SEO", "GEO"] },
  { id: "prop-lakeview-web", clientId: "lakeview", type: "Website", label: "Lakeview Terrace", identifier: "https://lakeviewterrace.example", modules: ["SEO", "GEO", "GMB"] },
  { id: "prop-vipshaadi-web", clientId: "vipshaadi", type: "Website", label: "Vip Shaadi", identifier: "https://vipshaadi.com", modules: ["SEO", "GEO", "REDDIT"] },
];

/**
 * Exact Client-wise Contracted Monthly Scope (2026-12):
 * - Cost Segregation: 10 Website Content, 20 Backlinks, 5 GP on actual
 * - Happy Co: 10 Website Content, 20 Backlinks, 5 Guest post
 * - Lakeview Terrace: 5 Website Content, 25 Backlinks, 5 Guest post
 * - AB Coffee: 5 Website Content, 30 Backlinks, 5 PR, 5 Guest post
 * - Vip Shaadi: 15 Website Content, 35 Backlinks, 5 Guest post
 */
const CLIENT_WISE_SCOPE_ITEMS: ScopePlanItem[] = [
  // Cost Segregation (Rajat)
  makePlanItem({ id: "scope-costseg-content", clientId: "costseg", propertyId: "prop-costseg-web", activityId: "geo-website-content", service: "SEO", linkedServices: ["SEO", "GEO"], category: "Content", activityName: "Website content", plannedQuantity: 10, completedQuantity: 7, unit: "pages", owner: "Rajat" }),
  makePlanItem({ id: "scope-costseg-backlinks", clientId: "costseg", propertyId: "prop-costseg-web", activityId: "seo-contextual-links", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Backlinks", plannedQuantity: 20, completedQuantity: 14, unit: "links", owner: "Rajat" }),
  makePlanItem({ id: "scope-costseg-gp", clientId: "costseg", propertyId: "prop-costseg-web", activityId: "seo-guest-post", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Guest post", plannedQuantity: 5, completedQuantity: 3, unit: "posts", owner: "Rajat", notes: "5 GP on actual" }),

  // Happy Co. (Ayush)
  makePlanItem({ id: "scope-happyco-content", clientId: "happyco", propertyId: "prop-happyco-web", activityId: "geo-website-content", service: "SEO", linkedServices: ["SEO", "GEO"], category: "Content", activityName: "Website content", plannedQuantity: 10, completedQuantity: 8, unit: "pages", owner: "Ayush" }),
  makePlanItem({ id: "scope-happyco-backlinks", clientId: "happyco", propertyId: "prop-happyco-web", activityId: "seo-contextual-links", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Backlinks", plannedQuantity: 20, completedQuantity: 16, unit: "links", owner: "Ayush" }),
  makePlanItem({ id: "scope-happyco-gp", clientId: "happyco", propertyId: "prop-happyco-web", activityId: "seo-guest-post", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Guest post", plannedQuantity: 5, completedQuantity: 4, unit: "posts", owner: "Ayush" }),

  // Lakeview Terrace (Ayush)
  makePlanItem({ id: "scope-lakeview-content", clientId: "lakeview", propertyId: "prop-lakeview-web", activityId: "geo-website-content", service: "SEO", linkedServices: ["SEO", "GEO"], category: "Content", activityName: "Website content", plannedQuantity: 5, completedQuantity: 4, unit: "pages", owner: "Ayush" }),
  makePlanItem({ id: "scope-lakeview-backlinks", clientId: "lakeview", propertyId: "prop-lakeview-web", activityId: "seo-contextual-links", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Backlinks", plannedQuantity: 25, completedQuantity: 19, unit: "links", owner: "Ayush" }),
  makePlanItem({ id: "scope-lakeview-gp", clientId: "lakeview", propertyId: "prop-lakeview-web", activityId: "seo-guest-post", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Guest post", plannedQuantity: 5, completedQuantity: 4, unit: "posts", owner: "Ayush" }),

  // AB Coffee (Krishna Kant)
  makePlanItem({ id: "scope-abcoffee-content", clientId: "abcoffee", propertyId: "prop-abcoffee-web", activityId: "geo-website-content", service: "SEO", linkedServices: ["SEO", "GEO"], category: "Content", activityName: "Website content", plannedQuantity: 5, completedQuantity: 5, unit: "pages", owner: "Krishna Kant" }),
  makePlanItem({ id: "scope-abcoffee-backlinks", clientId: "abcoffee", propertyId: "prop-abcoffee-web", activityId: "seo-contextual-links", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Backlinks", plannedQuantity: 30, completedQuantity: 24, unit: "links", owner: "Krishna Kant" }),
  makePlanItem({ id: "scope-abcoffee-pr", clientId: "abcoffee", propertyId: "prop-abcoffee-web", activityId: "geo-editorial-prs", service: "GEO", linkedServices: ["GEO", "SEO"], category: "Digital PR & Authority", activityName: "Editorial PR", plannedQuantity: 5, completedQuantity: 4, unit: "PRs", owner: "Krishna Kant" }),
  makePlanItem({ id: "scope-abcoffee-gp", clientId: "abcoffee", propertyId: "prop-abcoffee-web", activityId: "seo-guest-post", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Guest post", plannedQuantity: 5, completedQuantity: 5, unit: "posts", owner: "Krishna Kant" }),

  // Vip Shaadi (Anadi)
  makePlanItem({ id: "scope-vipshaadi-content", clientId: "vipshaadi", propertyId: "prop-vipshaadi-web", activityId: "geo-website-content", service: "SEO", linkedServices: ["SEO", "GEO"], category: "Content", activityName: "Website content", plannedQuantity: 15, completedQuantity: 12, unit: "pages", owner: "Anadi" }),
  makePlanItem({ id: "scope-vipshaadi-backlinks", clientId: "vipshaadi", propertyId: "prop-vipshaadi-web", activityId: "seo-contextual-links", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Backlinks", plannedQuantity: 35, completedQuantity: 28, unit: "links", owner: "Anadi" }),
  makePlanItem({ id: "scope-vipshaadi-gp", clientId: "vipshaadi", propertyId: "prop-vipshaadi-web", activityId: "seo-guest-post", service: "SEO", linkedServices: ["SEO"], category: "Off-Page / Authority", activityName: "Guest post", plannedQuantity: 5, completedQuantity: 4, unit: "posts", owner: "Anadi" }),
];

const DEFAULT_IMPLEMENTATIONS: ScopeImplementationImpact[] = [
  {
    id: "imp-vip-1",
    clientId: "vipshaadi",
    taskName: "Tech Audit & New Pillar Language Pages (5 Hindi/Regional Pages)",
    category: "Technical",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-05",
    seoDeliveredDate: "2026-11-12",
    clientImplementedDate: "2026-11-18",
    gscClicksPre: 1236,
    gscClicksPost: 1448,
    gscImprPre: 94647,
    gscImprPost: 125066,
    gaSessionsPre: 6263,
    gaSessionsPost: 6241,
    daPre: null,
    daPost: null,
    drPre: null,
    drPost: null,
    notes: "2-week window post-deployment: GSC clicks +17.2%, impressions +32.1%, Blog clicks 886 → 1,090.",
  },
  {
    id: "imp-vip-2",
    clientId: "vipshaadi",
    taskName: "SILO Structure / Internal Linking & Service Page Content Strategies",
    category: "On-Page",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-26",
    seoDeliveredDate: "2026-11-27",
    clientImplementedDate: null,
    gscClicksPre: 1448,
    gscClicksPost: null,
    gscImprPre: 125066,
    gscImprPost: null,
    gaSessionsPre: 6241,
    gaSessionsPost: null,
    daPre: null,
    daPost: null,
    drPre: null,
    drPost: null,
    notes: "Awaiting 12–13 new service pages live on client side before 2-week measurement begins.",
  },
  {
    id: "imp-cs-1",
    clientId: "costseg",
    taskName: "Migration Checklist (WP to Prismic) & Technical Audit Fixes",
    category: "Technical",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-04",
    seoDeliveredDate: "2026-11-07",
    clientImplementedDate: null,
    gscClicksPre: 55,
    gscClicksPost: null,
    gscImprPre: 21877,
    gscImprPost: null,
    gaSessionsPre: 81,
    gaSessionsPost: null,
    daPre: 19,
    daPost: null,
    drPre: 31,
    drPost: null,
    notes: "Implementation Pending with Cost Seg engineering; baseline DA 19 / DR 31 locked.",
  },
  {
    id: "imp-cs-2",
    clientId: "costseg",
    taskName: "AI Prompt Keyword Research & Competency Positioning Rollout",
    category: "GEO / AI",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-08",
    seoDeliveredDate: "2026-11-13",
    clientImplementedDate: "2026-11-20",
    gscClicksPre: 44,
    gscClicksPost: 58,
    gscImprPre: 13594,
    gscImprPost: 18867,
    gaSessionsPre: 81,
    gaSessionsPost: 92,
    daPre: 19,
    daPost: 19,
    drPre: 30,
    drPost: 31,
    notes: "2-week window: GSC clicks 44 → 58, GA organic users 81 → 92, DR 30 → 31, LLM sessions 20 → 50.",
  },
  {
    id: "imp-ab-1",
    clientId: "abcoffee",
    taskName: "Tech Audit, Local Menu Schema & Blog Topics Execution",
    category: "Technical",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-28",
    seoDeliveredDate: "2026-12-03",
    clientImplementedDate: "2026-12-04",
    gscClicksPre: 1351,
    gscClicksPost: 1431,
    gscImprPre: 48772,
    gscImprPost: 55179,
    gaSessionsPre: 1630,
    gaSessionsPost: 1915,
    daPre: 21,
    daPost: 21,
    drPre: 34,
    drPost: 34,
    notes: "Early window (Day 12/14): GSC impressions +13.1%, GA sessions 1,630 → 1,915.",
  },
  {
    id: "imp-lv-1",
    clientId: "lakeview",
    taskName: "Sitewide 301 Redirects (Trailing-Slash) & Deindexed Blog Recovery",
    category: "Technical",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-12-04",
    seoDeliveredDate: "2026-12-05",
    clientImplementedDate: null,
    gscClicksPre: 167,
    gscClicksPost: null,
    gscImprPre: 30907,
    gscImprPost: null,
    gaSessionsPre: null,
    gaSessionsPost: null,
    daPre: null,
    daPost: null,
    drPre: null,
    drPost: null,
    notes: "Client web team push pending; flagged after 2 blog URLs deindexed.",
  },
  {
    id: "imp-lv-2",
    clientId: "lakeview",
    taskName: "Assisted Living & Memory Care Blog Content Optimization",
    category: "Content",
    discoveredBy: "SEO Team",
    discoveredDate: "2026-11-18",
    seoDeliveredDate: "2026-11-22",
    clientImplementedDate: "2026-11-26",
    gscClicksPre: 43,
    gscClicksPost: 46,
    gscImprPre: 27117,
    gscImprPost: 8950,
    gaSessionsPre: null,
    gaSessionsPost: null,
    daPre: null,
    daPost: null,
    drPre: null,
    drPost: null,
    notes: "2-week window: Blog clicks grew +7% (43 → 46), /blog/when-to-move clicks 5 → 12.",
  },
];

function seedInitialState(): ScopeStoreState {
  return {
    catalogue: DEFAULT_ACTIVITY_MASTER,
    properties: CLIENT_PROPERTY_SEEDS,
    items: CLIENT_WISE_SCOPE_ITEMS,
    implementations: DEFAULT_IMPLEMENTATIONS,
    geoVisibility: [
      {
        id: "demo-geo-1",
        clientId: "abcoffee",
        prompt: "Best specialty coffee roasters in India",
        platform: "ChatGPT",
        brandPresent: true,
        citationsCount: 2,
        citedUrls: ["https://abcoffee.in/pages/specialty-arabica-india"],
        competitorMentions: "Blue Tokai, Third Wave Coffee",
        observedAt: "2026-12-12",
        notes: "Demo observation — brand cited in 2nd paragraph.",
        isDemo: true,
      },
      {
        id: "demo-geo-2",
        clientId: "abcoffee",
        prompt: "Where to buy freshly roasted arabica beans Mumbai",
        platform: "Google AI Overview",
        brandPresent: false,
        citationsCount: 0,
        citedUrls: [],
        competitorMentions: "Blue Tokai, Subko",
        observedAt: "2026-12-12",
        notes: "Demo baseline — absent from AI Overview listicle sources.",
        isDemo: true,
      },
    ],
  };
}

let scopeCache: { value: ScopeStoreState; expiresAt: number } | null = null;
const SCOPE_CACHE_TTL_MS = 30_000;

export async function readScopeStore(): Promise<ScopeStoreState> {
  if (scopeCache && Date.now() < scopeCache.expiresAt) {
    return scopeCache.value;
  }
  try {
    const raw = await fs.readFile(SCOPE_FILE, "utf8");
    const parsed = JSON.parse(raw) as ScopeStoreState;
    if (!Array.isArray(parsed.catalogue) || parsed.catalogue.length === 0) {
      parsed.catalogue = DEFAULT_ACTIVITY_MASTER;
    } else {
      const existingIds = new Set(parsed.catalogue.map((c) => c.id));
      const missingDefaults = DEFAULT_ACTIVITY_MASTER.filter((d) => !existingIds.has(d.id));
      if (missingDefaults.length > 0) {
        parsed.catalogue = [...parsed.catalogue, ...missingDefaults];
      }
    }

    const existingProps = Array.isArray(parsed.properties) ? parsed.properties : [];
    const propIds = new Set(existingProps.map((p) => p.id));
    const mergedProperties = [
      ...existingProps,
      ...CLIENT_PROPERTY_SEEDS.filter((p) => !propIds.has(p.id)),
    ];

    // Ensure all 5 canonical client-wise scope items exist cleanly without duplicating demo-scope-1..2
    const existingItems = Array.isArray(parsed.items)
      ? parsed.items.filter((i) => !i.id.startsWith("demo-scope-"))
      : [];
    const existingItemIds = new Set(existingItems.map((i) => i.id));
    const missingClientScopes = CLIENT_WISE_SCOPE_ITEMS.filter((i) => !existingItemIds.has(i.id));
    const mergedItems = [...existingItems, ...missingClientScopes];

    const existingImps = Array.isArray(parsed.implementations) ? parsed.implementations : [];
    const existingImpIds = new Set(existingImps.map((i) => i.id));
    const missingImps = DEFAULT_IMPLEMENTATIONS.filter((i) => !existingImpIds.has(i.id));
    const mergedImps = [...existingImps, ...missingImps];

    if (missingClientScopes.length > 0 || existingItems.length !== (parsed.items?.length ?? 0) || missingImps.length > 0) {
      const nextState: ScopeStoreState = {
        catalogue: parsed.catalogue ?? DEFAULT_ACTIVITY_MASTER,
        properties: mergedProperties,
        items: mergedItems,
        geoVisibility: Array.isArray(parsed.geoVisibility) ? parsed.geoVisibility : [],
        implementations: mergedImps,
      };
      await writeScopeStore(nextState);
      return nextState;
    }

    const resState: ScopeStoreState = {
      catalogue: parsed.catalogue ?? DEFAULT_ACTIVITY_MASTER,
      properties: mergedProperties,
      items: mergedItems,
      geoVisibility: Array.isArray(parsed.geoVisibility) ? parsed.geoVisibility : [],
      implementations: mergedImps,
    };
    scopeCache = { value: resState, expiresAt: Date.now() + SCOPE_CACHE_TTL_MS };
    return resState;
  } catch {
    const seeded = seedInitialState();
    scopeCache = { value: seeded, expiresAt: Date.now() + SCOPE_CACHE_TTL_MS };
    return seeded;
  }
}

export async function writeScopeStore(state: ScopeStoreState): Promise<void> {
  scopeCache = { value: state, expiresAt: Date.now() + SCOPE_CACHE_TTL_MS };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(SCOPE_FILE, JSON.stringify(state, null, 2), "utf8");
}

export function validateQuantities(planned: number | null, completed: number | null): string | null {
  if (planned !== null && (!Number.isFinite(planned) || planned < 0)) {
    return "Planned quantity must be blank or a non-negative number.";
  }
  if (completed !== null && (!Number.isFinite(completed) || completed < 0)) {
    return "Completed quantity must be blank or a non-negative number.";
  }
  return null;
}

export function roleCan(role: ScopeRole, action: "catalogue" | "plan" | "execute"): boolean {
  if (role === "client") return false;
  if (role === "team") return action === "execute";
  return true;
}

/**
 * Compute per-client Monthly Scope delivery summaries for the active period.
 */
export async function getClientScopeSummaryMap(
  period = "2026-12"
): Promise<Record<string, ScopeSummary>> {
  const store = await readScopeStore();
  const todayISO = new Date().toISOString().slice(0, 10);
  const byClient = new Map<string, ScopePlanItem[]>();

  for (const item of store.items) {
    if (period !== "all" && item.period !== period) continue;
    const list = byClient.get(item.clientId) ?? [];
    list.push(item);
    byClient.set(item.clientId, list);
  }

  const out: Record<string, ScopeSummary> = {};
  for (const [cid, list] of byClient.entries()) {
    out[cid] = computeScopeSummary(list, todayISO);
  }
  return out;
}

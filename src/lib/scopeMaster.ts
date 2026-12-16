export type ScopeServiceModule = "SEO" | "GEO" | "ASO" | "GMB" | "REDDIT";

export type ActivityCadence = "Monthly" | "One-time" | "Ongoing" | "Custom";

export type ScopeStatus =
  | "Not Started"
  | "In Progress"
  | "Awaiting Approval"
  | "Completed"
  | "Blocked"
  | "Not Applicable";

export type ScopePriority = "Low" | "Medium" | "High";

export type ScopeRole = "admin" | "team" | "client";

export interface ActivityMasterItem {
  id: string;
  service: ScopeServiceModule;
  category: string;
  name: string;
  description: string;
  unit: string;
  cadence: ActivityCadence;
  evidenceRequirement: string;
  /** Suggested catalogue addition beyond supplied reference sheets (*) */
  suggested?: boolean;
  /** Additional service modules this activity can map to cleanly (e.g. SEO + GEO). */
  sharedServices?: ScopeServiceModule[];
  archived?: boolean;
}

export interface ClientProperty {
  id: string;
  clientId: string;
  type: "Website" | "App" | "GMB Location";
  label: string;
  identifier: string; // URL, bundle/store ID, or city/address
  city?: string;
  modules: ScopeServiceModule[];
}

export interface ScopeHistoryEntry {
  at: string;
  actorRole: ScopeRole;
  summary: string;
}

export interface ScopePlanItem {
  id: string;
  clientId: string;
  propertyId?: string;
  activityId: string;
  /** Primary service module */
  service: ScopeServiceModule;
  /** Optional shared service tags (e.g. ["SEO", "GEO"]) */
  linkedServices: ScopeServiceModule[];
  /** When false (default), multi-service item is counted once in combined totals */
  separatelyContracted: boolean;
  category: string;
  activityName: string;
  /** Blank/null by default — never pre-filled with reference quantities */
  plannedQuantity: number | null;
  completedQuantity: number | null;
  unit: string;
  period: string; // YYYY-MM
  effectiveDate?: string;
  cadence: ActivityCadence;
  owner: string;
  dueDate: string;
  priority: ScopePriority;
  status: ScopeStatus;
  notes: string;
  wordCount?: string;
  niche?: string;
  linkQuality?: string;
  liveUrls: string[];
  attachmentNote?: string;
  comments: string[];
  completionDate?: string;
  // GMB-specific fields
  listingLocation?: string;
  city?: string;
  targetKeyword?: string;
  reviewAlertStatus?: "None" | "Monitoring" | "Alert Open" | "Resolved";
  clientAssetDependency?: string;
  kpiPeriod?: string;
  isDemo?: boolean;
  custom?: boolean;
  history: ScopeHistoryEntry[];
}

export interface ScopeImplementationImpact {
  id: string;
  clientId: string;
  taskName: string;
  category: "Technical" | "On-Page" | "Content" | "GEO / AI" | "Off-Page";
  discoveredBy: "SEO Team" | "Client";
  discoveredDate: string; // YYYY-MM-DD
  seoDeliveredDate: string | null;
  clientImplementedDate: string | null;
  /** 14-day pre vs 14-day post implementation metrics (GSC, GA, DA/DR). */
  gscClicksPre: number | null;
  gscClicksPost: number | null;
  gscImprPre: number | null;
  gscImprPost: number | null;
  gaSessionsPre: number | null;
  gaSessionsPost: number | null;
  daPre: number | null;
  daPost: number | null;
  drPre: number | null;
  drPost: number | null;
  notes?: string;
}

export interface GeoVisibilityEntry {
  id: string;
  clientId: string;
  prompt: string;
  platform: "ChatGPT" | "Perplexity" | "Google AI Overview" | "Claude" | "Gemini";
  brandPresent: boolean;
  citationsCount: number;
  citedUrls: string[];
  competitorMentions: string;
  observedAt: string; // YYYY-MM-DD
  notes: string;
  isDemo?: boolean;
}

export const SERVICE_MODULES: {
  key: ScopeServiceModule;
  title: string;
  subtitle: string;
}[] = [
  { key: "SEO", title: "SEO", subtitle: "Search Engine Optimization" },
  { key: "GEO", title: "GEO", subtitle: "AI Search Visibility" },
  { key: "ASO", title: "ASO", subtitle: "App Store Optimization" },
  { key: "GMB", title: "GMB / GBP", subtitle: "Google Business Profile" },
  { key: "REDDIT", title: "Reddit", subtitle: "Community & Subreddit Growth" },
];

export const SCOPE_STATUSES: ScopeStatus[] = [
  "Not Started",
  "In Progress",
  "Awaiting Approval",
  "Completed",
  "Blocked",
  "Not Applicable",
];

/**
 * Master Digital Marketing Activity Catalogue.
 * Strictly zero pre-filled reference quantities, word counts, DA, or traffic thresholds.
 */
export const DEFAULT_ACTIVITY_MASTER: ActivityMasterItem[] = [
  // ── 1. SEO — Search Engine Optimization (8) ──
  {
    id: "seo-new-blog-content",
    service: "SEO",
    category: "Content",
    name: "New blog content",
    description: "Keyword research, topic planning, content strategy, writing, publishing and optimisation of new blogs.",
    unit: "blogs",
    cadence: "Monthly",
    evidenceRequirement: "Published blog URLs",
    sharedServices: ["GEO"],
  },
  {
    id: "seo-new-landing-pages",
    service: "SEO",
    category: "Content & Architecture",
    name: "New landing pages",
    description: "Identify page opportunities; prepare content, metadata, headings and internal linking for new landing pages.",
    unit: "pages",
    cadence: "Monthly",
    evidenceRequirement: "Live landing page URLs",
    sharedServices: ["GEO"],
  },
  {
    id: "seo-existing-page-opt",
    service: "SEO",
    category: "On-Page Optimisation",
    name: "Existing page optimisation",
    description: "Refresh existing blogs and landing pages; improve search intent alignment, content, metadata and internal links.",
    unit: "pages",
    cadence: "Monthly",
    evidenceRequirement: "Updated page URLs + change notes",
    sharedServices: ["GEO"],
  },
  {
    id: "seo-contextual-links",
    service: "SEO",
    category: "Off-Page / Authority",
    name: "Contextual links – paid outreach",
    description: "Relevant editorial outreach and contextual backlinks; configure niche, domain quality, traffic and content requirements.",
    unit: "links",
    cadence: "Monthly",
    evidenceRequirement: "Live placement URLs + target URL",
  },
  {
    id: "seo-guest-post",
    service: "SEO",
    category: "Off-Page / Authority",
    name: "Guest post",
    description: "High-authority editorial guest post outreach, writing, placement, and live URL verification.",
    unit: "posts",
    cadence: "Monthly",
    evidenceRequirement: "Live guest post URLs",
  },
  {
    id: "seo-web20-blogs",
    service: "SEO",
    category: "Off-Page / Authority",
    name: "Web 2.0 (micro-niche) blogs",
    description: "Create relevant supporting content on appropriate platforms; track published URLs and quality.",
    unit: "posts",
    cadence: "Monthly",
    evidenceRequirement: "Published URLs",
  },
  {
    id: "seo-crafted-links",
    service: "SEO",
    category: "Off-Page / Authority",
    name: "Crafted links",
    description: "Profile, forum, Q&A and social-share links where relevant and permitted; record link type and live URL.",
    unit: "links",
    cadence: "Monthly",
    evidenceRequirement: "Link type + live URL",
  },
  {
    id: "seo-technical-onpage",
    service: "SEO",
    category: "Technical SEO",
    name: "Technical & on-page SEO",
    description: "Website audits, indexing checks, sitemap and robots review, schema, page experience, metadata and issue tracking.",
    unit: "fixes / audits",
    cadence: "Ongoing",
    evidenceRequirement: "Audit report / resolved issue URLs",
    suggested: true,
  },
  {
    id: "seo-keyword-perf-tracking",
    service: "SEO",
    category: "Reporting & Tracking",
    name: "Keyword & performance tracking",
    description: "Keyword research, rankings, organic clicks, impressions, sessions and conversion reporting.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Dashboard / KPI report link",
    suggested: true,
  },

  // ── 2. GEO — AI Search Visibility (8) ──
  {
    id: "geo-editorial-prs",
    service: "GEO",
    category: "Digital PR & Authority",
    name: "New editorial PRs",
    description: "Plan relevant editorial stories, coordinate outreach, track publication and record live PR URLs.",
    unit: "PRs",
    cadence: "Monthly",
    evidenceRequirement: "Live PR publication URLs",
  },
  {
    id: "geo-brand-mentions-listicles",
    service: "GEO",
    category: "AI Citations & Listicles",
    name: "Brand mentions – AI listicles",
    description: "Identify relevant listicles, comparison pages and third-party resources; track accurate brand mentions and their source URLs.",
    unit: "mentions",
    cadence: "Monthly",
    evidenceRequirement: "Source URLs with brand mention",
  },
  {
    id: "geo-link-insertion-listicles",
    service: "GEO",
    category: "AI Citations & Listicles",
    name: "Link insertion – AI listicles",
    description: "Request relevant contextual link placements on existing resources; track live links, disclosure and target URLs.",
    unit: "insertions",
    cadence: "Monthly",
    evidenceRequirement: "Live link URL + disclosure + target URL",
  },
  {
    id: "geo-website-content",
    service: "GEO",
    category: "AI-Answer Content (Shared)",
    name: "Website content",
    description: "Create or re-optimise blogs and landing pages for relevant search and AI-answer intent. Reuse shared SEO deliverables rather than duplicating them.",
    unit: "pages",
    cadence: "Monthly",
    evidenceRequirement: "Published / updated page URLs",
    sharedServices: ["SEO"],
  },
  {
    id: "geo-bing-indexnow",
    service: "GEO",
    category: "Indexing & Crawlability",
    name: "Bing IndexNow integration",
    description: "Initial key setup, sitemap review and test submission; ongoing submission of eligible new or updated URLs, monitoring and maintenance. Submission does not guarantee indexing.",
    unit: "submissions / checks",
    cadence: "Ongoing",
    evidenceRequirement: "Key setup verification + submission log",
  },
  {
    id: "geo-reddit-threads",
    service: "GEO",
    category: "Community Visibility",
    name: "Reddit – threads",
    description: "Identify relevant existing discussions and create useful new threads where allowed. Track thread URLs, topic relevance and status.",
    unit: "threads",
    cadence: "Monthly",
    evidenceRequirement: "Thread URLs + topic relevance note",
    sharedServices: ["REDDIT"],
  },
  {
    id: "geo-reddit-comments",
    service: "GEO",
    category: "Community Visibility",
    name: "Reddit – comments",
    description: "Contribute helpful, transparent responses where permitted. Do not automate fake reviews, impersonation or undisclosed promotion.",
    unit: "comments",
    cadence: "Monthly",
    evidenceRequirement: "Comment URLs + transparency check",
    sharedServices: ["REDDIT"],
  },
  {
    id: "geo-ai-visibility-monitoring",
    service: "GEO",
    category: "Measurement",
    name: "AI visibility monitoring",
    description: "Track prompts, platform, brand presence, citations, cited URLs, competitor mentions and date of observation. Maintain baseline and change over time.",
    unit: "prompt checks",
    cadence: "Monthly",
    evidenceRequirement: "Prompt observation log",
    suggested: true,
  },

  // ── 3. ASO — App Store Optimization (6) ──
  {
    id: "aso-audit-research",
    service: "ASO",
    category: "Research & Audit",
    name: "App store audit & research",
    description: "Audit app listing and competitors; research relevant keywords by store, market and language.",
    unit: "audits",
    cadence: "One-time",
    evidenceRequirement: "Audit & keyword matrix",
  },
  {
    id: "aso-metadata-opt",
    service: "ASO",
    category: "Store Listing",
    name: "Metadata optimisation",
    description: "Optimise app title, subtitle, short and long descriptions, and keyword fields where supported.",
    unit: "updates",
    cadence: "Monthly",
    evidenceRequirement: "Updated store metadata doc / live store link",
  },
  {
    id: "aso-creative-opt",
    service: "ASO",
    category: "Creatives & Conversion",
    name: "Creative optimisation",
    description: "Review app icon, screenshots, preview video and creative copy; plan experiments where supported.",
    unit: "assets / tests",
    cadence: "Monthly",
    evidenceRequirement: "Creative brief / experiment link",
  },
  {
    id: "aso-ratings-reviews",
    service: "ASO",
    category: "Reputation",
    name: "Ratings & reviews",
    description: "Monitor genuine reviews, prepare responses and identify recurring feedback; no incentivised or fabricated reviews.",
    unit: "responses",
    cadence: "Ongoing",
    evidenceRequirement: "Review response log + feedback summary",
  },
  {
    id: "aso-listing-performance",
    service: "ASO",
    category: "Reporting",
    name: "Listing performance",
    description: "Track keyword rankings, store impressions, product page views, installs and conversion rates where available.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Store analytics report",
  },
  {
    id: "aso-release-localisation",
    service: "ASO",
    category: "Release Management",
    name: "Release & localisation",
    description: "Maintain listing update history, localised metadata, experiment results and approval status.",
    unit: "releases",
    cadence: "Custom",
    evidenceRequirement: "Release changelog + approval record",
  },

  // ── 4. GMB / GBP Optimization (26 deliverables across SoW categories) ──
  // Research & Tracking Setup for GMB
  {
    id: "gmb-strategy-planning",
    service: "GMB",
    category: "Research & Tracking Setup for GMB",
    name: "Strategy and planning for GMB listings",
    description: "Define listing-level optimisation roadmap across target locations and cities.",
    unit: "plans",
    cadence: "One-time",
    evidenceRequirement: "GMB strategy document",
  },
  {
    id: "gmb-hyperlocal-kw-research",
    service: "GMB",
    category: "Research & Tracking Setup for GMB",
    name: "Hyperlocal keyword research by city",
    description: "Research city- and neighbourhood-level search terms per GMB listing.",
    unit: "keyword sets",
    cadence: "One-time",
    evidenceRequirement: "City keyword sheet",
  },
  {
    id: "gmb-competitor-market-analysis",
    service: "GMB",
    category: "Research & Tracking Setup for GMB",
    name: "Competitor and market analysis",
    description: "Benchmark local pack competitors, categories, reviews and posting cadence.",
    unit: "analyses",
    cadence: "One-time",
    evidenceRequirement: "Competitor benchmark sheet",
  },
  {
    id: "gmb-hyperlocal-rank-setup",
    service: "GMB",
    category: "Research & Tracking Setup for GMB",
    name: "Hyperlocal keyword rank tracking setup",
    description: "Configure grid / city-level local rank tracking for target keywords and locations.",
    unit: "locations",
    cadence: "One-time",
    evidenceRequirement: "Tracking dashboard URL",
  },
  // Listing Optimization
  {
    id: "gmb-nomenclature",
    service: "GMB",
    category: "Listing Optimization",
    name: "GMB nomenclature",
    description: "Define business name and targeted keyword strategy; use the genuine business name and avoid keyword stuffing.",
    unit: "listings",
    cadence: "One-time",
    evidenceRequirement: "Live GBP profile URL",
  },
  {
    id: "gmb-description-update",
    service: "GMB",
    category: "Listing Optimization",
    name: "GMB description update",
    description: "Write and publish compliant, locally relevant business description copy.",
    unit: "listings",
    cadence: "Monthly",
    evidenceRequirement: "Updated description screenshot / URL",
  },
  {
    id: "gmb-listing-management",
    service: "GMB",
    category: "Listing Optimization",
    name: "Listing management",
    description: "Content updates, review management and negative review alerts to the brand.",
    unit: "listings",
    cadence: "Ongoing",
    evidenceRequirement: "Activity log & alert status",
  },
  {
    id: "gmb-hyperlocal-content-opt",
    service: "GMB",
    category: "Listing Optimization",
    name: "Content optimisation for hyperlocal visibility in focused categories",
    description: "Align primary/secondary categories, services and copy for focused local categories.",
    unit: "listings",
    cadence: "Monthly",
    evidenceRequirement: "Profile update record",
  },
  {
    id: "gmb-posts-media-uploads",
    service: "GMB",
    category: "Listing Optimization",
    name: "GMB posts and media uploads (client-provided assets)",
    description: "Publish Google Business posts and upload photos/media supplied by the client.",
    unit: "posts",
    cadence: "Monthly",
    evidenceRequirement: "Post URLs + asset dependency note",
  },
  // Follow-up & Monitoring Phase
  {
    id: "gmb-kpi-checks-verification",
    service: "GMB",
    category: "Follow-up & Monitoring Phase",
    name: "KPI checks and live implementation verification",
    description: "Verify published listing changes remain live and check core GBP KPIs.",
    unit: "checks",
    cadence: "Monthly",
    evidenceRequirement: "Verification checklist",
  },
  {
    id: "gmb-measure-impact",
    service: "GMB",
    category: "Follow-up & Monitoring Phase",
    name: "Measure implementation impact on performance",
    description: "Compare pre/post implementation profile actions and hyperlocal visibility.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Impact summary note",
  },
  // Authority Building
  {
    id: "gmb-local-citations",
    service: "GMB",
    category: "Authority Building",
    name: "Authority building for GMB listings (local citations)",
    description: "Build and clean up consistent NAP citations across trusted local directories.",
    unit: "citations",
    cadence: "Monthly",
    evidenceRequirement: "Live citation URLs",
  },
  {
    id: "gmb-profile-creation",
    service: "GMB",
    category: "Authority Building",
    name: "Profile creation on relevant eligible platforms",
    description: "Create verified business profiles on eligible industry and regional directories.",
    unit: "profiles",
    cadence: "Monthly",
    evidenceRequirement: "Live profile URLs",
  },
  {
    id: "gmb-image-promotion",
    service: "GMB",
    category: "Authority Building",
    name: "Image promotion",
    description: "Publish and optimise geo-relevant business imagery across listing surfaces.",
    unit: "images",
    cadence: "Monthly",
    evidenceRequirement: "Live media links",
  },
  {
    id: "gmb-listing-description-content",
    service: "GMB",
    category: "Authority Building",
    name: "Listing description content",
    description: "Prepare tailored directory and listing description copy for authority profiles.",
    unit: "descriptions",
    cadence: "Monthly",
    evidenceRequirement: "Copy doc / live listing URLs",
  },
  // Reporting
  {
    id: "gmb-dashboard-analysis",
    service: "GMB",
    category: "Reporting",
    name: "GMB dashboard analysis",
    description: "Analyse GBP Insights metrics across views, searches and customer actions.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Dashboard link / export",
  },
  {
    id: "gmb-brand-growth-reporting",
    service: "GMB",
    category: "Reporting",
    name: "Brand growth reporting (monthly data analysis)",
    description: "Monthly analysis of branded vs discovery searches and local growth.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Monthly report link",
  },
  {
    id: "gmb-competitor-data-insights",
    service: "GMB",
    category: "Reporting",
    name: "Competitor analysis (data insights)",
    description: "Track shifts in local pack competitors, ratings velocity and visibility share.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Competitor insights summary",
  },
  {
    id: "gmb-review-analysis",
    service: "GMB",
    category: "Reporting",
    name: "Review analysis (positive and negative)",
    description: "Categorise positive and negative review themes and alert on recurring issues.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Review sentiment breakdown",
  },
  {
    id: "gmb-multi-listing-dashboard",
    service: "GMB",
    category: "Reporting",
    name: "Dashboard to track performance across all listings",
    description: "Maintain unified reporting dashboard across every client GMB location.",
    unit: "dashboards",
    cadence: "Ongoing",
    evidenceRequirement: "Multi-location dashboard URL",
  },
  // Additional selectable GMB master activities
  {
    id: "gmb-profile-audit-verification",
    service: "GMB",
    category: "Existing Master Activities",
    name: "Profile audit and verification",
    description: "Audit GBP completeness, verification status, suspension risks and duplicates.",
    unit: "listings",
    cadence: "One-time",
    evidenceRequirement: "Audit checklist + verification proof",
  },
  {
    id: "gmb-business-details-attributes",
    service: "GMB",
    category: "Existing Master Activities",
    name: "Business details and attributes",
    description: "Maintain accurate hours, holiday hours, attributes, phone numbers and URLs.",
    unit: "listings",
    cadence: "Ongoing",
    evidenceRequirement: "GBP attributes log",
  },
  {
    id: "gmb-services-products",
    service: "GMB",
    category: "Existing Master Activities",
    name: "Services and products",
    description: "Populate and update GBP services and product catalogue items per location.",
    unit: "listings",
    cadence: "Monthly",
    evidenceRequirement: "Live services/products screenshot",
  },
  {
    id: "gmb-review-qa-responses",
    service: "GMB",
    category: "Existing Master Activities",
    name: "Genuine review and Q&A responses",
    description: "Draft and publish authentic, timely replies to customer reviews and Q&A.",
    unit: "responses",
    cadence: "Ongoing",
    evidenceRequirement: "Review & Q&A response log",
  },
  {
    id: "gmb-nap-consistency",
    service: "GMB",
    category: "Existing Master Activities",
    name: "Business information consistency",
    description: "Audit and align Name, Address, Phone (NAP) consistency across website and directories.",
    unit: "audits",
    cadence: "Monthly",
    evidenceRequirement: "NAP consistency report",
  },
  {
    id: "gmb-action-tracking",
    service: "GMB",
    category: "Existing Master Activities",
    name: "Profile views, calls, clicks and direction tracking",
    description: "Track available profile views, calls, website clicks and direction requests per KPI period.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "KPI period export",
  },

  // ── 5. Reddit — Community & Subreddit Growth ──
  {
    id: "reddit-subreddit-mapping",
    service: "REDDIT",
    category: "Research & Setup",
    name: "Subreddit research & rule mapping",
    description: "Identify relevant niche subreddits, community rules, flair requirements and moderation guidelines.",
    unit: "subreddits",
    cadence: "One-time",
    evidenceRequirement: "Subreddit rule matrix",
  },
  {
    id: "reddit-organic-threads",
    service: "REDDIT",
    category: "Community Threads",
    name: "Reddit – original threads",
    description: "Create helpful, rule-compliant discussions in target subreddits; track thread URLs, relevance and status.",
    unit: "threads",
    cadence: "Monthly",
    evidenceRequirement: "Live thread URLs",
    sharedServices: ["GEO"],
  },
  {
    id: "reddit-helpful-comments",
    service: "REDDIT",
    category: "Community Engagement",
    name: "Reddit – contextual comments",
    description: "Contribute transparent, value-first answers to active discussions without impersonation or undisclosed promotion.",
    unit: "comments",
    cadence: "Monthly",
    evidenceRequirement: "Live comment URLs",
    sharedServices: ["GEO"],
  },
  {
    id: "reddit-mention-monitoring",
    service: "REDDIT",
    category: "Monitoring & Sentiment",
    name: "Reddit brand & competitor monitoring",
    description: "Track brand mentions, recurring customer questions and thread rankings in Google & AI search.",
    unit: "reports",
    cadence: "Monthly",
    evidenceRequirement: "Mention & thread log",
  },
];

export interface ScopeSummary {
  totalItems: number;
  plannedTotal: number | null;
  completedTotal: number;
  completionRatePct: number | null; // null when no planned targets set (shown as N/A, never 0)
  pendingCount: number;
  overdueCount: number;
  completedCount: number;
  blockedCount: number;
  sharedDedupedCount: number;
  byService: Record<
    ScopeServiceModule,
    {
      items: number;
      planned: number | null;
      completed: number;
      completionRatePct: number | null;
    }
  >;
}

/**
 * Computes deduplicated planned vs completed totals, pending/overdue counts,
 * and completion rates. Shared deliverables mapped to multiple services (e.g. SEO + GEO)
 * are counted ONCE in combined totals unless `separatelyContracted` is true.
 * Missing targets yield `null` (rendered as N/A, never treated as zero).
 */
export function computeScopeSummary(items: ScopePlanItem[], todayISO: string): ScopeSummary {
  const active = items.filter((i) => i.status !== "Not Applicable");

  let plannedSum = 0;
  let hasAnyPlanned = false;
  let completedSum = 0;
  let pendingCount = 0;
  let overdueCount = 0;
  let completedCount = 0;
  let blockedCount = 0;
  let sharedDedupedCount = 0;

  const byService: ScopeSummary["byService"] = {
    SEO: { items: 0, planned: null, completed: 0, completionRatePct: null },
    GEO: { items: 0, planned: null, completed: 0, completionRatePct: null },
    ASO: { items: 0, planned: null, completed: 0, completionRatePct: null },
    GMB: { items: 0, planned: null, completed: 0, completionRatePct: null },
    REDDIT: { items: 0, planned: null, completed: 0, completionRatePct: null },
  };
  const servicePlannedAcc: Record<ScopeServiceModule, { sum: number; has: boolean }> = {
    SEO: { sum: 0, has: false },
    GEO: { sum: 0, has: false },
    ASO: { sum: 0, has: false },
    GMB: { sum: 0, has: false },
    REDDIT: { sum: 0, has: false },
  };

  for (const item of active) {
    const p = item.plannedQuantity !== null && item.plannedQuantity > 0 ? item.plannedQuantity : null;
    const c = item.completedQuantity !== null && item.completedQuantity >= 0 ? item.completedQuantity : 0;

    // Combined totals: each item is counted ONCE unless separatelyContracted multiplies by linkedServices
    const mult = item.separatelyContracted ? Math.max(1, item.linkedServices.length) : 1;
    if (item.linkedServices.length > 1 && !item.separatelyContracted) {
      sharedDedupedCount++;
    }

    if (p !== null) {
      hasAnyPlanned = true;
      plannedSum += p * mult;
    }
    completedSum += c * mult;

    if (item.status === "Completed") completedCount++;
    else if (item.status === "Blocked") blockedCount++;
    else pendingCount++;

    if (
      item.dueDate &&
      item.dueDate < todayISO &&
      item.status !== "Completed" &&
      item.status !== "Not Applicable"
    ) {
      overdueCount++;
    }

    // Per-service attribution (appears under every linked service tag)
    const servicesToCredit = item.linkedServices.length > 0 ? item.linkedServices : [item.service];
    for (const svc of servicesToCredit) {
      byService[svc].items++;
      if (p !== null) {
        servicePlannedAcc[svc].has = true;
        servicePlannedAcc[svc].sum += p;
      }
      byService[svc].completed += c;
    }
  }

  for (const svc of ["SEO", "GEO", "ASO", "GMB", "REDDIT"] as ScopeServiceModule[]) {
    const acc = servicePlannedAcc[svc];
    byService[svc].planned = acc.has ? acc.sum : null;
    byService[svc].completionRatePct =
      acc.has && acc.sum > 0 ? Math.round((byService[svc].completed / acc.sum) * 1000) / 10 : null;
  }

  const plannedTotal = hasAnyPlanned ? plannedSum : null;
  const completionRatePct =
    plannedTotal !== null && plannedTotal > 0 ? Math.round((completedSum / plannedTotal) * 1000) / 10 : null;

  return {
    totalItems: active.length,
    plannedTotal,
    completedTotal: completedSum,
    completionRatePct,
    pendingCount,
    overdueCount,
    completedCount,
    blockedCount,
    sharedDedupedCount,
    byService,
  };
}

// ─────────────────────────────────────────────────────────────
// Account Pulse — shared domain types
// These describe the data the "kitchen" (rules engine) works on.
// ─────────────────────────────────────────────────────────────

export type ServiceKey =
  | "technical"
  | "content"
  | "offpage"
  | "aisearch"
  | "local"
  | "gmb"
  | "aso"
  | "digitalpr"
  | "cro";

export interface ServiceMeta {
  key: ServiceKey;
  label: string;
  short: string;
}

export type Evidence = "strong" | "moderate" | "weak" | "none";

/** Billing currency for a client. Figures are shown in this; portfolio totals normalise to USD. */
export type Currency = "USD" | "INR";

/** One service line for a client. Levels are in contracted "units/month". */
export interface ClientService {
  key: ServiceKey;
  /** Units contracted per month. 0 = not bought. */
  contracted: number;
  /** Units actually delivered this month. */
  delivered: number;
  /** Units the evidence says the client needs. */
  expected: number;
  /** Price per unit per month (USD). */
  pricePerUnit: number;
  /** Deprecated optional pitch effort field (unused). */
  pitchHours?: number;
  /** Strength of the evidence behind the expected level. */
  evidence: Evidence;
  /** Times the client has asked for this work outside scope. */
  asks: number;
  /** One-line reason the evidence points this way. */
  evidenceNote?: string;
  /** True when this line is a running add-on rather than core retainer scope. */
  isAddOn?: boolean;
}

export interface DataSources {
  /** GA4 property id, or null when not connected. */
  ga4: string | null;
  /** GSC site URL, or null when not connected. */
  gsc: string | null;
  /** Name of the uploaded KPI sheet, or null. */
  sheet: string | null;
  /** Linked Google Drive folder ID for this client. */
  driveFolderId?: string | null;
  /** Direct URL to the client's Google Drive folder. */
  driveFolderUrl?: string | null;
  /** Linked Google Spreadsheet ID (Master SEP). */
  sheetId?: string | null;
  /** Direct URL to the client's Google Spreadsheet. */
  sheetUrl?: string | null;
}

export interface MonthPoint {
  /** ISO-ish month label, e.g. "2026-11". */
  month: string;
  clicks: number;
}

/** Values an account manager types in. null = not yet entered (flagged, rescaled). */
export interface ManagerInputs {
  relationship: number | null;
  communication: number | null;
  commercial: number | null;
}

export interface RelationshipSignals {
  reviewCallsHeld: number;
  reviewCallsPlanned: number;
  consecutiveMissedCalls: number;
  approvalsPending: number;
  recommendationsLive: number;
  recommendationsTotal: number;
  lastContactDays: number;
}

export interface OutOfScopeRequest {
  id: string;
  date: string;
  text: string;
  service: ServiceKey;
  /** AI-suggested hours, correctable by the AM. */
  estimatedHours: number;
  inScope: boolean;
}

export interface Client {
  id: string;
  name: string;
  /** Primary client website domain, e.g. "abcoffee.in". */
  domain?: string;
  /** Competitor domains tracked for this client. */
  competitors?: string[];
  industry: string;
  accountManager: string;
  /** Billing currency. Defaults to USD when absent. */
  currency?: Currency;
  /** Monthly retainer, in the client's currency. */
  retainer: number;
  /** Planned delivery hours per month (from the retainer). */
  plannedHours: number;
  /** Monthly organic-clicks target. */
  monthlyTarget: number;
  scope: string;
  services: ClientService[];
  history: MonthPoint[];
  manager: ManagerInputs;
  relationship: RelationshipSignals;
  requests: OutOfScopeRequest[];
  /** Hours already used this month (delivery). */
  hoursUsed: number;
  /** Where this client's data comes from. */
  dataSources?: DataSources;
  /** ISO date the client was onboarded (absent for seed clients). */
  createdAt?: string;
}

export interface AccountManager {
  name: string;
  /** Free pitch hours this month across the whole book. */
  freeHours: number;
}

// ── Engine output types ──

export type Band = "green" | "amber" | "red";

export interface HealthParam {
  key: string;
  label: string;
  weight: number;
  /** 0–100, or null when the input is missing. */
  score: number | null;
  /** Effective weight after rescaling around missing inputs. */
  effectiveWeight: number;
  note?: string;
}

export interface HealthResult {
  score: number;
  band: Band;
  params: HealthParam[];
  missing: string[];
  reason: string;
}

export interface WorkloadResult {
  plannedUnits: number;
  deliveredUnits: number;
  /** Ratio of delivered / planned scope units (e.g. 1.15 = 15% over-delivered). */
  usedPct: number;
  varianceUnits: number;
  deliveryStatus: "over" | "on-track" | "under";
  outOfScopeRequests: number;
  overPlan: boolean;
  earlyAlert: boolean;
  repeatedOutOfScope: { service: ServiceKey; count: number }[];
}

export interface Gap {
  key: ServiceKey;
  label: string;
  kind: "adoption" | "delivery" | "none";
  gap: number;
  contracted: number;
  delivered: number;
  expected: number;
}

export interface Opportunity {
  clientId: string;
  clientName: string;
  accountManager: string;
  /** Currency of this opportunity's amounts (the client's currency). */
  currency: Currency;
  opportunityKind: "Upsell" | "Cross-Sell";
  service: ServiceKey;
  serviceLabel: string;
  gapUnits: number;
  currentState: string;
  recommendedPlan: string;
  performanceTrigger: string;
  competitorSignals: string[];
  monthlyPrice: number;
  expectedValue: number;
  /** Proposed expansion lift as a percentage of the client's current monthly retainer. */
  retainerLiftPct: number;
  /** Expected value lift as a percentage of the client's current monthly retainer. */
  expectedLiftPct: number;
  acceptance: number;
  acceptanceReasons: string[];
  priorityScore: number;
  blocked: boolean;
  blockReason?: string;
  alreadyBuys: boolean;
}

export type ActionKind =
  | "rescue"
  | "escalate"
  | "wins"
  | "wins-scope"
  | "expand"
  | "convert";

export interface Recommendation {
  kind: ActionKind;
  label: string;
  rationale: string;
  draftKind: DraftKind;
}

export type DraftKind = "rescue" | "wins" | "pitch" | "scope";

export interface ForecastModelWeight {
  key: "naive" | "trend" | "yoy";
  label: string;
  weight: number;
  mae: number;
}

export interface ForecastCheck {
  month: string;
  actual: number;
  predicted: number;
  lower: number;
  upper: number;
  inRange: boolean;
  error: number;
  absPctError: number;
}

export interface ForecastResult {
  clientId: string;
  nextMonth: string;
  forecast: number;
  lower: number;
  upper: number;
  reliable: boolean;
  reliabilityReason: string;
  driftDetected: boolean;
  driftMonth: string | null;
  driftReason: string;
  weights: ForecastModelWeight[];
  checks: ForecastCheck[];
  wape: number;
  bias: number;
  baselineWape: number;
  usingCorrection: boolean;
}

export interface ClientView {
  client: Client;
  health: HealthResult;
  workload: WorkloadResult;
  gaps: Gap[];
  recommendation: Recommendation;
  topOpportunity: Opportunity | null;
}

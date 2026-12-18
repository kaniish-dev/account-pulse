import type { BgoDimensionScore, HealthWeightsConfig, ImplementationItem } from "./blueprintHealth";
import type { ClientCommunicationTracking, ClientRelationshipTracking } from "./healthFramework";
import type { BrandRegexConfig } from "./forecastSystem";
import type { KeywordProjectionInput } from "./keywordForecast";
import type { MomDeliverableRow, SepSnapshotSummary } from "./sepParser";
import type { WowMomReport } from "./wowMom";

export type BlueprintRole =
  | "Founder"
  | "Super Administrator"
  | "Management / Manager"
  | "Finance / Authorized Management"
  | "BGO"
  | "Account Manager"
  | "Client Manager"
  | "Execution Team Manager"
  | "SEO/GEO Team Lead"
  | "SEO Execution"
  | "Content Team"
  | "Outreach"
  | "Backlink"
  | "Read-only Viewer";

export const BLUEPRINT_ROLES: BlueprintRole[] = [
  "Founder",
  "Super Administrator",
  "Management / Manager",
  "Finance / Authorized Management",
  "BGO",
  "Account Manager",
  "Client Manager",
  "Execution Team Manager",
  "SEO/GEO Team Lead",
  "SEO Execution",
  "Content Team",
  "Outreach",
  "Backlink",
  "Read-only Viewer",
];

export interface RolePermissions {
  canViewRetainer: boolean;
  canViewProfitability: boolean;
  canEditHealthWeights: boolean;
  canApproveClientComms: boolean;
  canViewAiCosts: boolean;
  canEditSep: boolean;
  canGeneratePptx: boolean;
}

export function getRolePermissions(role: BlueprintRole): RolePermissions {
  switch (role) {
    case "Founder":
    case "Super Administrator":
    case "Management / Manager":
      return {
        canViewRetainer: true,
        canViewProfitability: true,
        canEditHealthWeights: true,
        canApproveClientComms: true,
        canViewAiCosts: true,
        canEditSep: true,
        canGeneratePptx: true,
      };
    case "Finance / Authorized Management":
      return {
        canViewRetainer: true,
        canViewProfitability: true,
        canEditHealthWeights: false,
        canApproveClientComms: false,
        canViewAiCosts: true,
        canEditSep: false,
        canGeneratePptx: true,
      };
    case "BGO":
      return {
        canViewRetainer: true,
        canViewProfitability: true,
        canEditHealthWeights: false,
        canApproveClientComms: true,
        canViewAiCosts: false,
        canEditSep: true,
        canGeneratePptx: true,
      };
    case "Account Manager":
    case "Client Manager":
    case "Execution Team Manager":
      return {
        canViewRetainer: true,
        canViewProfitability: true,
        canEditHealthWeights: false,
        canApproveClientComms: true,
        canViewAiCosts: false,
        canEditSep: true,
        canGeneratePptx: true,
      };
    case "SEO/GEO Team Lead":
      return {
        canViewRetainer: false,
        canViewProfitability: false,
        canEditHealthWeights: false,
        canApproveClientComms: false,
        canViewAiCosts: false,
        canEditSep: true,
        canGeneratePptx: true,
      };
    case "SEO Execution":
    case "Content Team":
    case "Outreach":
    case "Backlink":
      return {
        canViewRetainer: false,
        canViewProfitability: false,
        canEditHealthWeights: false,
        canApproveClientComms: false,
        canViewAiCosts: false,
        canEditSep: true,
        canGeneratePptx: false,
      };
    case "Read-only Viewer":
      return {
        canViewRetainer: false,
        canViewProfitability: false,
        canEditHealthWeights: false,
        canApproveClientComms: false,
        canViewAiCosts: false,
        canEditSep: false,
        canGeneratePptx: false,
      };
  }
}

export type WorkflowStage =
  | "Research"
  | "Submitted for QC"
  | "Approved"
  | "Rejected"
  | "Rework"
  | "Execution"
  | "Delivery verification"
  | "Master SEP reconciliation";

export interface TeamWorkflowTask {
  id: string;
  clientId: string;
  title: string;
  assigneeRole: BlueprintRole;
  assigneeName: string;
  stage: WorkflowStage;
  dueDate: string;
  qcReviewer?: string;
  reworkCount: number;
  inMasterSep: boolean;
  chatDoneClaimed: boolean;
  updatedAt: string;
}

export type HandoffAlertSeverity = "high" | "medium" | "low";

export interface HandoffAlert {
  id: string;
  clientId: string;
  type:
    | "approved_no_client_email"
    | "am_sla_breach"
    | "qc_pending"
    | "missing_from_sep"
    | "chat_done_unverified";
  severity: HandoffAlertSeverity;
  message: string;
  owner: string;
  resolved: boolean;
  detectedAt: string;
}

export interface ClientCommunicationRecord {
  id: string;
  clientId: string;
  channel: "Email" | "Teams" | "Slack" | "Outlook" | "Gmail" | "Call MOM";
  subject: string;
  draftBody: string;
  humanApproved: boolean;
  approvedBy?: string;
  sentAt?: string;
  status: "Draft (Awaiting Human Approval)" | "Approved & Queued" | "Sent";
}

export interface Radar37Snapshot {
  clientId: string;
  capturedAt: string;
  aiVisibilityPct: number | null;
  promptsTracking: number | null;
  promptsCiting: number | null;
  promptsMentioning: number | null;
  visibilityScore: number | null;
  brandMentions: number | null;
  websiteCitations: number | null;
  uniqueCitedPages: number | null;
  shareOfVoicePct: number | null;
  sourceLabel: string;
}

export interface AiUsageLog {
  id: string;
  provider: string;
  model: string;
  operation: string;
  clientId: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  cacheHit: boolean;
  fallbackUsed: boolean;
  timestamp: string;
}

export interface ClientAuthoritySnapshot {
  da: number | null;
  dr: number | null;
  spamScore: number | null;
  referringDomains: number | null;
  pageSpeedMobile: number | null;
  pageSpeedDesktop: number | null;
}

export interface ClientContractedFlags {
  seo: boolean;
  geo: boolean;
  offPage: boolean;
  blogs: boolean;
  momDeliverables: boolean;
}

export type ServiceCatalogKey =
  | "SEO"
  | "GEO / AI SEO"
  | "Google Business Profile"
  | "Review Management"
  | "Google Merchant Center"
  | "App Store Optimization"
  | "Reddit / Forum Marketing"
  | "Digital PR";

export interface ServiceHealthEntry {
  service: ServiceCatalogKey;
  owner: string;
  scopeSummary: string;
  plannedQty: number;
  deliveredQty: number;
  healthScore: number | null;
  status: "Healthy" | "Watch" | "At Risk" | "Insufficient Data";
}

export interface AuditLogEntry {
  id: string;
  user: string;
  role: BlueprintRole;
  timestamp: string;
  clientId: string;
  action: string;
  previousValue: string;
  updatedValue: string;
  source: string;
  approvalStatus: "Approved" | "System Logged" | "Pending Human Sign-off";
}

export interface CompetitorBenchmark {
  id: string;
  clientId: string;
  domain: string;
  dr: number | null;
  estOrganicTraffic: number | null;
  referringDomains: number | null;
  visibilityChangePct: number | null;
  source: "Ahrefs Manual Export" | "SEMrush / Live Crawl" | "SERP Check" | "Client Profile";
  capturedAt: string;
}

export interface MarketEventRecord {
  id: string;
  date: string;
  category:
    | "Google Core Update"
    | "Google Spam Update"
    | "SERP Volatility"
    | "AI Overview Shift"
    | "Tracking / GA4 Issue"
    | "Industry News";
  title: string;
  affectedIndustries: string[];
  severity: "high" | "medium" | "low";
  notes: string;
}

export interface ForecastRevisionRecord {
  id: string;
  clientId: string;
  version: string;
  cadence: "Twice-Monthly Check" | "Monthly Consolidated";
  previousProjectedTraffic: number;
  revisedProjectedTraffic: number;
  actualObservedTraffic: number | null;
  errorPct: number | null;
  confirmedObservations: string[];
  supportingEvidence: string[];
  contradictoryEvidence: string[];
  missingInformation: string[];
  confidenceLevel: "High" | "Medium" | "Low";
  revisionReason: string;
  correctiveAction: string;
  preservedPriorModel: boolean;
  createdAt: string;
}

export interface ForecastKpiTargets {
  nonBrandedClicks6mTarget: number | null;
  mozDa6mTarget: number | null;
  ahrefsDr6mTarget: number | null;
  aiVisibilityScoreTarget: number | null;
  aiCitationsTarget: number | null;
  aioKeywordsTarget: number | null;
  llmReferrals6mTarget: number | null;
  top20KeywordsTarget: number | null;
  updatedAt: string;
}

export interface BlueprintOpsState {
  sepDataVersion?: number;
  activeRole: BlueprintRole;
  healthConfig: HealthWeightsConfig;
  bgoScoresByClient: Record<string, BgoDimensionScore[]>;
  relationshipByClient?: Record<string, ClientRelationshipTracking>;
  communicationByClient?: Record<string, ClientCommunicationTracking>;
  brandRegexByClient?: Record<string, BrandRegexConfig>;
  kpiTargetsByClient?: Record<string, ForecastKpiTargets>;
  implementationByClient: Record<string, ImplementationItem[]>;
  serviceHealthByClient: Record<string, ServiceHealthEntry[]>;
  momDeliverablesByClient: Record<string, MomDeliverableRow[]>;
  wowMomReports: WowMomReport[];
  radar37ByClient: Record<string, Radar37Snapshot>;
  keywordsByClient: Record<string, KeywordProjectionInput[]>;
  authorityByClient: Record<string, ClientAuthoritySnapshot>;
  contractedByClient: Record<string, ClientContractedFlags>;
  competitorsByClient: Record<string, CompetitorBenchmark[]>;
  marketEvents: MarketEventRecord[];
  forecastRevisions: ForecastRevisionRecord[];
  workflowTasks: TeamWorkflowTask[];
  handoffAlerts: HandoffAlert[];
  communicationLogs: ClientCommunicationRecord[];
  sepSnapshots: SepSnapshotSummary[];
  auditLogs: AuditLogEntry[];
  aiBudgetMonthlyUsd: number;
  aiFallbackEnabled: boolean;
  aiUsageLogs: AiUsageLog[];
}

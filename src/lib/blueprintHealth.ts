/**
 * Blueprint v1.1 Account Health Engine
 *
 * Composition:
 *   SEO Health (50%) + BGO/AM Coordination (25%) + Implementation Health (25%)
 *
 * Bands:
 *   85–100 Green | 70–84 Amber | 50–69 Orange | 0–49 Red
 *   + "Insufficient Data" when required pillar data is missing (never auto-zero).
 */

export type BlueprintBand =
  | "green"
  | "amber"
  | "orange"
  | "red"
  | "insufficient_data";

export type ImplementationStatus =
  | "Not shared"
  | "Shared with client"
  | "Awaiting client approval"
  | "Approved"
  | "In progress"
  | "Implemented"
  | "Verified"
  | "Rejected"
  | "Not applicable";

export type ResponsibleParty = "Agency" | "Client";

export interface BgoDimensionScore {
  key:
    | "communication_management"
    | "follow_ups_closure"
    | "meeting_governance"
    | "client_satisfaction"
    | "expectation_scope"
    | "proactive_ownership"
    | "documentation_hygiene";
  label: string;
  weightPct: number; // default sum = 100
  score: number | null; // 0-100 or null if missing
  notes?: string;
}

export const DEFAULT_BGO_DIMENSIONS: Omit<BgoDimensionScore, "score">[] = [
  {
    key: "communication_management",
    label: "Communication management",
    weightPct: 15,
  },
  {
    key: "follow_ups_closure",
    label: "Follow-ups & action closure",
    weightPct: 20,
  },
  {
    key: "meeting_governance",
    label: "Meeting & reporting governance",
    weightPct: 15,
  },
  {
    key: "client_satisfaction",
    label: "Client satisfaction & relationship",
    weightPct: 20,
  },
  {
    key: "expectation_scope",
    label: "Expectation & scope management",
    weightPct: 10,
  },
  {
    key: "proactive_ownership",
    label: "Proactive ownership & escalation",
    weightPct: 15,
  },
  {
    key: "documentation_hygiene",
    label: "Documentation & hygiene",
    weightPct: 5,
  },
];

export interface ImplementationItem {
  id: string;
  clientId: string;
  recommendation: string;
  category: "Technical" | "Content" | "On-Page" | "GEO / AI" | "Off-Page" | "CRO";
  recommendedDate: string;
  deliveredDate?: string | null;
  responsibleParty: ResponsibleParty;
  clientOwner?: string;
  status: ImplementationStatus;
  verificationDate?: string | null;
  dueDate?: string | null;
  blocker?: string;
  delayReason?: string;
  isOverdue?: boolean;
}

export interface PillarResult {
  score: number | null; // null => insufficient data
  weight: number; // 0.5, 0.25, 0.25
  sufficient: boolean;
  reason?: string;
}

export interface ImplementationPillarSummary extends PillarResult {
  totalItems: number;
  applicableItems: number;
  agencyDeliveredCount: number;
  clientImplementedCount: number;
  clientBlockedCount: number;
  agencyDeliveryPct: number | null;
  clientAdoptionPct: number | null;
}

export interface HealthWeightsConfig {
  performanceWeight: number; // default 50
  serviceWeight: number; // default 25
  coordinationWeight: number; // default 25
  greenMin: number; // default 85
  amberMin: number; // default 70
  orangeMin: number; // default 50
}

export const DEFAULT_HEALTH_CONFIG: HealthWeightsConfig = {
  performanceWeight: 50,
  serviceWeight: 25,
  coordinationWeight: 25,
  greenMin: 85,
  amberMin: 70,
  orangeMin: 50,
};

export type RedAccountDiagnosisCategory =
  | "Scope execution failure"
  | "Client implementation delay"
  | "External market impact"
  | "Insufficient contracted scope"
  | "Genuine expansion opportunity"
  | "Healthy / Monitor";

export interface BlueprintHealthEvaluation {
  clientId: string;
  overallScore: number | null;
  provisionalScore: number | null; // weighted score across available pillars only
  band: BlueprintBand;
  bandLabel: string;
  seoHealth: PillarResult;
  bgoAmHealth: PillarResult & { dimensions: BgoDimensionScore[] };
  implementationHealth: ImplementationPillarSummary;
  alerts: string[];
  redDiagnosis: RedAccountDiagnosisCategory;
  evaluatedAt: string;
}

export function classifyBlueprintBand(
  score: number | null,
  hasAllPillars: boolean,
  config: HealthWeightsConfig = DEFAULT_HEALTH_CONFIG
): { band: BlueprintBand; label: string } {
  if (score === null || !hasAllPillars) {
    return { band: "insufficient_data", label: "Insufficient Data" };
  }
  if (score >= config.greenMin) return { band: "green", label: "Healthy (Green)" };
  if (score >= config.amberMin) return { band: "amber", label: "Watch (Amber)" };
  if (score >= config.orangeMin) return { band: "orange", label: "At Risk (Orange)" };
  return { band: "red", label: "Critical (Red)" };
}

export function computeBgoCoordinationScore(
  dimensions: BgoDimensionScore[]
): PillarResult & { dimensions: BgoDimensionScore[] } {
  const scored = dimensions.filter(
    (d) => typeof d.score === "number" && Number.isFinite(d.score)
  );
  if (scored.length === 0) {
    return {
      score: null,
      weight: 0.25,
      sufficient: false,
      reason: "No BGO/AM coordination KPIs recorded yet.",
      dimensions,
    };
  }
  const scoredWeight = scored.reduce((s, d) => s + d.weightPct, 0);
  if (scoredWeight < 50) {
    return {
      score: null,
      weight: 0.25,
      sufficient: false,
      reason: `Only ${scoredWeight}% of BGO/AM KPI weights have data (minimum 50% required).`,
      dimensions,
    };
  }
  const weightedSum = scored.reduce(
    (s, d) => s + Math.max(0, Math.min(100, d.score ?? 0)) * d.weightPct,
    0
  );
  return {
    score: Math.round((weightedSum / scoredWeight) * 10) / 10,
    weight: 0.25,
    sufficient: true,
    dimensions,
  };
}

const AGENCY_DELIVERED_STATUSES = new Set<ImplementationStatus>([
  "Shared with client",
  "Awaiting client approval",
  "Approved",
  "In progress",
  "Implemented",
  "Verified",
]);

const CLIENT_IMPLEMENTED_STATUSES = new Set<ImplementationStatus>([
  "Implemented",
  "Verified",
]);

/**
 * Agency gets fair delivery credit when deliverables are handed off cleanly,
 * even if awaiting client implementation. Client-side delays are tracked separately
 * so client adoption drag alerts leadership without unfairly penalizing delivery.
 */
export function computeImplementationHealth(
  items: ImplementationItem[]
): ImplementationPillarSummary {
  const applicable = items.filter((i) => i.status !== "Not applicable");
  if (applicable.length === 0) {
    return {
      score: null,
      weight: 0.25,
      sufficient: false,
      reason: "No applicable implementation recommendations logged.",
      totalItems: items.length,
      applicableItems: 0,
      agencyDeliveredCount: 0,
      clientImplementedCount: 0,
      clientBlockedCount: 0,
      agencyDeliveryPct: null,
      clientAdoptionPct: null,
    };
  }

  let totalPoints = 0;
  let agencyDeliveredCount = 0;
  let clientImplementedCount = 0;
  let clientBlockedCount = 0;

  for (const item of applicable) {
    const isAgencyDelivered =
      Boolean(item.deliveredDate) || AGENCY_DELIVERED_STATUSES.has(item.status);
    if (isAgencyDelivered) agencyDeliveredCount += 1;
    if (CLIENT_IMPLEMENTED_STATUSES.has(item.status)) clientImplementedCount += 1;

    const blockedOnClient =
      item.responsibleParty === "Client" &&
      (item.status === "Shared with client" ||
        item.status === "Awaiting client approval" ||
        Boolean(item.blocker));
    if (blockedOnClient) clientBlockedCount += 1;

    // Score each item cleanly:
    // Verified = 100, Implemented = 95, In progress / Approved = 88,
    // Shared/Awaiting client approval (agency delivered cleanly) = 82 (fair credit unless rejected/overdue agency),
    // Not shared / overdue agency = 35, Rejected = 60 (delivered but rejected -> needs alignment review)
    let pts = 35;
    switch (item.status) {
      case "Verified":
        pts = 100;
        break;
      case "Implemented":
        pts = 95;
        break;
      case "In progress":
      case "Approved":
        pts = 88;
        break;
      case "Shared with client":
      case "Awaiting client approval":
        pts = item.responsibleParty === "Client" ? 84 : 74;
        break;
      case "Rejected":
        pts = 60;
        break;
      case "Not shared":
        pts = item.isOverdue ? 20 : 45;
        break;
    }
    totalPoints += pts;
  }

  const score = Math.round((totalPoints / applicable.length) * 10) / 10;
  const agencyDeliveryPct = Math.round((agencyDeliveredCount / applicable.length) * 100);
  const clientAdoptionPct = Math.round((clientImplementedCount / applicable.length) * 100);

  return {
    score,
    weight: 0.25,
    sufficient: true,
    totalItems: items.length,
    applicableItems: applicable.length,
    agencyDeliveredCount,
    clientImplementedCount,
    clientBlockedCount,
    agencyDeliveryPct,
    clientAdoptionPct,
  };
}

export function diagnoseRedAccount(params: {
  band: BlueprintBand;
  seoScore: number | null;
  impl: ImplementationPillarSummary;
  hasMarketImpact?: boolean;
}): RedAccountDiagnosisCategory {
  if (params.band === "green") return "Healthy / Monitor";
  if ((params.impl.agencyDeliveryPct ?? 100) < 70) {
    return "Scope execution failure";
  }
  if (params.impl.clientBlockedCount > 0 && (params.impl.clientAdoptionPct ?? 100) < 60) {
    return "Client implementation delay";
  }
  if (params.hasMarketImpact) {
    return "External market impact";
  }
  if ((params.seoScore ?? 100) < 60 && (params.impl.agencyDeliveryPct ?? 0) >= 85) {
    return "Insufficient contracted scope";
  }
  return "Genuine expansion opportunity";
}

export function computeBlueprintHealth(params: {
  clientId: string;
  seoScore: number | null;
  seoReason?: string;
  bgoDimensions: BgoDimensionScore[];
  implementationItems: ImplementationItem[];
  config?: HealthWeightsConfig;
  hasMarketImpact?: boolean;
  evaluatedAt?: string;
}): BlueprintHealthEvaluation {
  const cfg = params.config ?? DEFAULT_HEALTH_CONFIG;
  const totalCfgWeight =
    cfg.performanceWeight + cfg.serviceWeight + cfg.coordinationWeight || 100;
  const wPerf = cfg.performanceWeight / totalCfgWeight;
  const wCoord = cfg.coordinationWeight / totalCfgWeight;
  const wServ = cfg.serviceWeight / totalCfgWeight;

  const seoHealth: PillarResult =
    typeof params.seoScore === "number" && Number.isFinite(params.seoScore)
      ? {
          score: Math.round(Math.max(0, Math.min(100, params.seoScore)) * 10) / 10,
          weight: wPerf,
          sufficient: true,
        }
      : {
          score: null,
          weight: wPerf,
          sufficient: false,
          reason: params.seoReason || "SEO KPI / visibility metrics not provided.",
        };

  const bgoAmRaw = computeBgoCoordinationScore(params.bgoDimensions);
  const bgoAmHealth = { ...bgoAmRaw, weight: wCoord };
  const implRaw = computeImplementationHealth(params.implementationItems);
  const implementationHealth = { ...implRaw, weight: wServ };

  const pillars: PillarResult[] = [seoHealth, bgoAmHealth, implementationHealth];
  const hasAllPillars = pillars.every((p) => p.sufficient && p.score !== null);

  const availableWeight = pillars.reduce(
    (sum, p) => (p.sufficient && p.score !== null ? sum + p.weight : sum),
    0
  );
  const provisionalScore =
    availableWeight > 0
      ? Math.round(
          (pillars.reduce(
            (sum, p) =>
              p.sufficient && p.score !== null ? sum + p.score * p.weight : sum,
            0
          ) /
            availableWeight) *
            10
        ) / 10
      : null;

  const overallScore = hasAllPillars ? provisionalScore : null;
  const { band, label } = classifyBlueprintBand(overallScore, hasAllPillars, cfg);

  const alerts: string[] = [];
  if (!seoHealth.sufficient && seoHealth.reason) alerts.push(`SEO Pillar: ${seoHealth.reason}`);
  if (!bgoAmHealth.sufficient && bgoAmHealth.reason)
    alerts.push(`BGO/AM Pillar: ${bgoAmHealth.reason}`);
  if (!implementationHealth.sufficient && implementationHealth.reason)
    alerts.push(`Implementation Pillar: ${implementationHealth.reason}`);
  if (implementationHealth.clientBlockedCount > 0) {
    alerts.push(
      `${implementationHealth.clientBlockedCount} deliverable(s) delivered by agency but awaiting client action/approval.`
    );
  }

  return {
    clientId: params.clientId,
    overallScore,
    provisionalScore,
    band,
    bandLabel: label,
    seoHealth,
    bgoAmHealth,
    implementationHealth,
    alerts,
    redDiagnosis: diagnoseRedAccount({
      band,
      seoScore: seoHealth.score,
      impl: implementationHealth,
      hasMarketImpact: params.hasMarketImpact,
    }),
    evaluatedAt: params.evaluatedAt || new Date().toISOString().slice(0, 10),
  };
}

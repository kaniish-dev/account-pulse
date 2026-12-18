export type HealthBucketId =
  | "performance"
  | "delivery"
  | "relationship"
  | "communication"
  | "commercial";

export interface HealthBucketDefinition {
  id: HealthBucketId;
  title: string;
  focus: string;
  dimensionCategory: string;
  higherLevelPillar: "Performance (50%)" | "Service (25%)" | "Coordination (25%)";
  owners: string;
  coreQuestion: string;
}

export const FIVE_BUCKET_FRAMEWORK: Record<HealthBucketId, HealthBucketDefinition> = {
  performance: {
    id: "performance",
    title: "Performance",
    focus: "Business and SEO results",
    dimensionCategory: "Outcomes",
    higherLevelPillar: "Performance (50%)",
    owners: "SEO / GEO Lead + Account Manager",
    coreQuestion: "Are organic, GEO/AI Overviews, Reddit, and authority outcomes hitting growth targets?",
  },
  delivery: {
    id: "delivery",
    title: "Delivery Items",
    focus: "Execution and deliverable completion",
    dimensionCategory: "Execution",
    higherLevelPillar: "Service (25%)",
    owners: "Execution Team Manager + Delivery Leads",
    coreQuestion: "Are contracted monthly Scope Master deliverables being shipped on time across buckets?",
  },
  relationship: {
    id: "relationship",
    title: "Relationship",
    focus: "Client trust, satisfaction and retention risk",
    dimensionCategory: "Client experience",
    higherLevelPillar: "Coordination (25%)",
    owners: "BGO + Account Manager",
    coreQuestion: "Does the client trust the agency, feel satisfied with value, and intend to retain & expand?",
  },
  communication: {
    id: "communication",
    title: "Communication",
    focus: "Responsiveness, follow-ups and coordination",
    dimensionCategory: "Operational discipline",
    higherLevelPillar: "Coordination (25%)",
    owners: "BGO + Account Manager",
    coreQuestion: "Are responses, follow-ups, MOMs, action closures, and internal handoffs happening within SLA?",
  },
  commercial: {
    id: "commercial",
    title: "Commercial",
    focus: "Revenue, profitability and scope management",
    dimensionCategory: "Financial health",
    higherLevelPillar: "Service (25%)",
    owners: "Founder / BGO + Account Manager + Client Manager",
    coreQuestion: "Is unit delivery yield profitable within scope, or are over-delivery & extra asks compressing margin?",
  },
};

export interface FrameworkKpiDef {
  key: string;
  name: string;
  description: string;
}

export interface FrameworkKraDef {
  key: string;
  activity: string;
  completionCondition: string;
}

// ── 2. Relationship Health KPIs & KRAs (Outcome + Experience, NOT email counts) ──

export const RELATIONSHIP_KPIS: FrameworkKpiDef[] = [
  {
    key: "client_satisfaction",
    name: "Client Satisfaction",
    description: "Client satisfaction score from feedback, reviews and interactions",
  },
  {
    key: "client_sentiment",
    name: "Client Sentiment",
    description: "Positive, neutral or negative sentiment in emails, meetings and feedback",
  },
  {
    key: "relationship_stability",
    name: "Relationship Stability",
    description: "Whether the relationship is stable, deteriorating or improving",
  },
  {
    key: "complaint_management",
    name: "Complaint Management",
    description: "Number and severity of unresolved client complaints",
  },
  {
    key: "client_retention_risk",
    name: "Client Retention Risk",
    description: "Signals indicating cancellation, dissatisfaction or reduced confidence",
  },
  {
    key: "expectation_alignment",
    name: "Expectation Alignment",
    description: "Whether client expectations match actual service capabilities and agreed outcomes",
  },
  {
    key: "stakeholder_relationship",
    name: "Stakeholder Relationship",
    description: "Relationship quality with the client's key decision-makers and POCs",
  },
  {
    key: "proactive_relationship_management",
    name: "Proactive Relationship Management",
    description: "Whether the BGO/AM proactively checks client satisfaction rather than waiting for complaints",
  },
  {
    key: "client_confidence",
    name: "Client Confidence",
    description: "Whether the client demonstrates confidence in the agency's recommendations and execution",
  },
  {
    key: "relationship_recovery",
    name: "Relationship Recovery",
    description: "How effectively the team resolves dissatisfaction and restores client confidence",
  },
];

export const RELATIONSHIP_KRAS: FrameworkKraDef[] = [
  {
    key: "rel_health_check",
    activity: "Regular client health check",
    completionCondition: "Periodic client satisfaction check completed",
  },
  {
    key: "rel_feedback_collection",
    activity: "Feedback collection",
    completionCondition: "Client feedback collected and recorded",
  },
  {
    key: "rel_negative_resolution",
    activity: "Negative feedback resolution",
    completionCondition: "Complaint addressed and resolution communicated",
  },
  {
    key: "rel_concern_management",
    activity: "Client concern management",
    completionCondition: "Every major concern has an owner and resolution plan",
  },
  {
    key: "rel_expectation_management",
    activity: "Expectation management",
    completionCondition: "Changes in expectations discussed and agreed upon",
  },
  {
    key: "rel_stakeholder_mapping",
    activity: "Stakeholder mapping",
    completionCondition: "Key decision-makers and client POCs identified",
  },
  {
    key: "rel_risk_identification",
    activity: "Relationship risk identification",
    completionCondition: "Potential dissatisfaction or churn signals flagged",
  },
  {
    key: "rel_improvement_plan",
    activity: "Relationship improvement plan",
    completionCondition: "Action plan created for accounts showing relationship deterioration",
  },
];

// ── 3. Communication Health KPIs, Formulas & KRAs (Operational Discipline) ──

export const COMMUNICATION_KPIS: FrameworkKpiDef[] = [
  {
    key: "response_sla_adherence",
    name: "Response SLA Adherence",
    description: "Whether client emails and queries receive responses within the defined SLA",
  },
  {
    key: "communication_timeliness",
    name: "Communication Timeliness",
    description: "Whether updates are shared at the promised time",
  },
  {
    key: "followup_compliance",
    name: "Follow-up Compliance",
    description: "Whether pending queries, approvals and dependencies are followed up on time",
  },
  {
    key: "meeting_governance",
    name: "Meeting Governance",
    description: "Whether scheduled meetings happen and meeting outputs are shared",
  },
  {
    key: "action_item_closure",
    name: "Action Item Closure",
    description: "Whether commitments from meetings and discussions are completed by their deadlines",
  },
  {
    key: "reporting_communication",
    name: "Reporting Communication",
    description: "Whether reports and performance updates are communicated on schedule",
  },
  {
    key: "internal_coordination",
    name: "Internal Coordination",
    description: "Whether information is shared between SEO, delivery teams, BGO and AM without delays",
  },
];

export const COMMUNICATION_KRAS: FrameworkKraDef[] = [
  {
    key: "comm_query_ack",
    activity: "Client query acknowledgement",
    completionCondition: "Query acknowledged within defined SLA",
  },
  {
    key: "comm_query_resolution",
    activity: "Client query resolution",
    completionCondition: "Proper response or resolution provided within agreed timeline",
  },
  {
    key: "comm_pending_query_followup",
    activity: "Pending query follow-up",
    completionCondition: "Follow-up sent before the due date",
  },
  {
    key: "comm_approval_followup",
    activity: "Client approval follow-up",
    completionCondition: "Pending approvals chased according to follow-up schedule",
  },
  {
    key: "comm_internal_followup",
    activity: "Internal task follow-up",
    completionCondition: "Responsible department contacted before the dependency deadline",
  },
  {
    key: "comm_meeting_scheduling",
    activity: "Meeting scheduling",
    completionCondition: "Meeting scheduled according to agreed frequency",
  },
  {
    key: "comm_meeting_minutes",
    activity: "Meeting minutes",
    completionCondition: "MOM shared within the defined timeline",
  },
  {
    key: "comm_meeting_action_tracking",
    activity: "Meeting action tracking",
    completionCondition: "Every action item assigned an owner and deadline",
  },
  {
    key: "comm_action_followup",
    activity: "Action item follow-up",
    completionCondition: "Pending action items followed up before their deadlines",
  },
  {
    key: "comm_monthly_reporting",
    activity: "Monthly reporting communication",
    completionCondition: "Report shared within the agreed reporting window",
  },
  {
    key: "comm_performance_update",
    activity: "Performance update",
    completionCondition: "Significant performance changes communicated proactively",
  },
  {
    key: "comm_escalation_comm",
    activity: "Escalation communication",
    completionCondition: "Relevant stakeholders informed within the escalation SLA",
  },
  {
    key: "comm_update_commitments",
    activity: "Client update commitments",
    completionCondition: "Updates delivered on the date promised to the client",
  },
];

// ── 4. Mutual-Exclusivity Task Boundary (Prevents Double Counting) ──

export interface TaskBucketMapping {
  activity: string;
  bucket: "Relationship" | "Communication";
}

export const RELATIONSHIP_VS_COMMUNICATION_BOUNDARIES: TaskBucketMapping[] = [
  { activity: "Replying to client email within SLA", bucket: "Communication" },
  { activity: "Following up on pending client approval", bucket: "Communication" },
  { activity: "Sharing monthly SEO reports", bucket: "Communication" },
  { activity: "Sending meeting minutes", bucket: "Communication" },
  { activity: "Closing meeting action items", bucket: "Communication" },
  { activity: "Checking client satisfaction", bucket: "Relationship" },
  { activity: "Managing an unhappy client", bucket: "Relationship" },
  { activity: "Building trust with decision-makers", bucket: "Relationship" },
  { activity: "Handling client dissatisfaction", bucket: "Relationship" },
  { activity: "Managing client expectations", bucket: "Relationship" },
  { activity: "Identifying potential client churn", bucket: "Relationship" },
  { activity: "Communicating a scope change", bucket: "Communication" },
  { activity: "Ensuring client agrees with revised scope", bucket: "Relationship" },
  { activity: "Escalating an internal delivery delay", bucket: "Communication" },
  { activity: "Restoring client confidence after a delivery failure", bucket: "Relationship" },
];

// ── 5. Role-wise KRA Ownership: BGO vs Account Manager ──

export interface RoleOwnershipRow {
  responsibility: string;
  bgoRole: string;
  accountManagerRole: string;
  bucket: "Communication" | "Relationship" | "Commercial";
}

export const BGO_VS_AM_OWNERSHIP: RoleOwnershipRow[] = [
  {
    responsibility: "Daily client communication",
    bgoRole: "Primary",
    accountManagerRole: "Oversight",
    bucket: "Communication",
  },
  {
    responsibility: "Client query tracking (Ack + Resolution)",
    bgoRole: "Primary",
    accountManagerRole: "Oversight",
    bucket: "Communication",
  },
  {
    responsibility: "Internal team follow-ups",
    bgoRole: "Primary",
    accountManagerRole: "Support / escalation",
    bucket: "Communication",
  },
  {
    responsibility: "Delivery status updates",
    bgoRole: "Primary",
    accountManagerRole: "Oversight",
    bucket: "Communication",
  },
  {
    responsibility: "Client meetings",
    bgoRole: "Joint",
    accountManagerRole: "Joint",
    bucket: "Communication",
  },
  {
    responsibility: "Meeting minutes and action tracking",
    bgoRole: "Primary",
    accountManagerRole: "Oversight",
    bucket: "Communication",
  },
  {
    responsibility: "Client satisfaction & retention risk monitoring",
    bgoRole: "Joint",
    accountManagerRole: "Joint",
    bucket: "Relationship",
  },
  {
    responsibility: "Expectation alignment & confidence recovery",
    bgoRole: "Support",
    accountManagerRole: "Primary",
    bucket: "Relationship",
  },
];

// ── Live Per-Client Tracking State & Automated Formula Computations ──

export interface ClientRelationshipTracking {
  sentiment: "Positive" | "Neutral" | "Negative";
  stability: "Improving" | "Stable" | "Deteriorating";
  unresolvedComplaints: number;
  retentionRiskLevel: "Low" | "Watch" | "High";
  kpiScores: Record<string, number>; // keyed by RELATIONSHIP_KPIS[].key (0-100)
  completedKras: Record<string, boolean>; // keyed by RELATIONSHIP_KRAS[].key
}

export interface ClientCommunicationTracking {
  queriesTotal: number;
  queriesAcknowledgedInSla: number;
  queriesResolvedInSla: number;
  followUpsDue: number;
  followUpsOnTime: number;
  actionsDue: number;
  actionsClosedOnTime: number;
  reportsDue: number;
  reportsSharedOnTime: number;
  kpiScores: Record<string, number>; // keyed by COMMUNICATION_KPIS[].key (0-100)
  completedKras: Record<string, boolean>; // keyed by COMMUNICATION_KRAS[].key
}

export interface ComputedCommunicationMetrics {
  ackSlaPct: number | null;
  responseSlaPct: number | null;
  followUpCompliancePct: number | null;
  actionItemClosurePct: number | null;
  reportingTimelinessPct: number | null;
  compositeScore: number;
}

function pct(num: number, den: number): number | null {
  if (!Number.isFinite(den) || den <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((num / den) * 100)));
}

export function computeCommunicationMetrics(
  t: ClientCommunicationTracking
): ComputedCommunicationMetrics {
  const ackSlaPct = pct(t.queriesAcknowledgedInSla, t.queriesTotal);
  const responseSlaPct = pct(t.queriesResolvedInSla, t.queriesTotal);
  const followUpCompliancePct = pct(t.followUpsOnTime, t.followUpsDue);
  const actionItemClosurePct = pct(t.actionsClosedOnTime, t.actionsDue);
  const reportingTimelinessPct = pct(t.reportsSharedOnTime, t.reportsDue);

  const formulaParts = [
    responseSlaPct,
    followUpCompliancePct,
    actionItemClosurePct,
    reportingTimelinessPct,
  ].filter((x): x is number => x !== null);

  const compositeScore =
    formulaParts.length > 0
      ? Math.round(formulaParts.reduce((s, n) => s + n, 0) / formulaParts.length)
      : 0;

  return {
    ackSlaPct,
    responseSlaPct,
    followUpCompliancePct,
    actionItemClosurePct,
    reportingTimelinessPct,
    compositeScore,
  };
}

export function createDefaultRelationshipTracking(
  baseScore: number | null = 80
): ClientRelationshipTracking {
  const clamped = Math.max(35, Math.min(98, Math.round(baseScore ?? 80)));
  const kpiScores: Record<string, number> = {};
  RELATIONSHIP_KPIS.forEach((k, idx) => {
    const offset = (idx % 3) * 2 - 2;
    kpiScores[k.key] = Math.max(20, Math.min(100, clamped + offset));
  });
  const completedKras: Record<string, boolean> = {};
  RELATIONSHIP_KRAS.forEach((k, idx) => {
    completedKras[k.key] = clamped >= 70 ? idx < 7 : idx < 4;
  });

  return {
    sentiment: clamped >= 75 ? "Positive" : clamped >= 55 ? "Neutral" : "Negative",
    stability: clamped >= 80 ? "Improving" : clamped >= 55 ? "Stable" : "Deteriorating",
    unresolvedComplaints: clamped >= 75 ? 0 : clamped >= 55 ? 1 : 2,
    retentionRiskLevel: clamped >= 75 ? "Low" : clamped >= 55 ? "Watch" : "High",
    kpiScores,
    completedKras,
  };
}

export function createDefaultCommunicationTracking(
  baseScore: number | null = 82
): ClientCommunicationTracking {
  const clamped = Math.max(40, Math.min(98, Math.round(baseScore ?? 82)));
  const queriesTotal = 20;
  const queriesAcknowledgedInSla = Math.min(
    queriesTotal,
    Math.max(10, Math.round(((clamped + 4) / 100) * queriesTotal))
  );
  const queriesResolvedInSla = Math.min(
    queriesAcknowledgedInSla,
    Math.max(8, Math.round((clamped / 100) * queriesTotal))
  );
  const followUpsDue = 12;
  const followUpsOnTime = Math.min(
    followUpsDue,
    Math.max(5, Math.round((clamped / 100) * followUpsDue))
  );
  const actionsDue = 10;
  const actionsClosedOnTime = Math.min(
    actionsDue,
    Math.max(4, Math.round(((clamped - 2) / 100) * actionsDue))
  );
  const reportsDue = 4;
  const reportsSharedOnTime = clamped >= 85 ? 4 : clamped >= 65 ? 3 : 2;

  const kpiScores: Record<string, number> = {};
  COMMUNICATION_KPIS.forEach((k, idx) => {
    const offset = idx % 2 === 0 ? 2 : -2;
    kpiScores[k.key] = Math.max(30, Math.min(100, clamped + offset));
  });

  const completedKras: Record<string, boolean> = {};
  COMMUNICATION_KRAS.forEach((k, idx) => {
    completedKras[k.key] = clamped >= 75 ? idx < 11 : idx < 8;
  });

  return {
    queriesTotal,
    queriesAcknowledgedInSla,
    queriesResolvedInSla,
    followUpsDue,
    followUpsOnTime,
    actionsDue,
    actionsClosedOnTime,
    reportsDue,
    reportsSharedOnTime,
    kpiScores,
    completedKras,
  };
}

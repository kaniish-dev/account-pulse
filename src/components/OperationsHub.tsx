"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  MailCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { PageHeader } from "./PageHeader";
import { useSlidingIndicator } from "./Tactile";
import type {
  BgoDimensionScore,
  BlueprintHealthEvaluation,
  HealthWeightsConfig,
  ImplementationItem,
  ImplementationStatus,
  ResponsibleParty,
} from "@/lib/blueprintHealth";
import {
  BLUEPRINT_ROLES,
  type AuditLogEntry,
  type BlueprintRole,
  type ClientCommunicationRecord,
  type HandoffAlert,
  type Radar37Snapshot,
  type RolePermissions,
  type ServiceHealthEntry,
  type TeamWorkflowTask,
  type WorkflowStage,
} from "@/lib/opsTypes";

type OpsTab = "health" | "workflow" | "comms" | "audit";

interface OpsPayload {
  ops: {
    activeRole: BlueprintRole;
    healthConfig: HealthWeightsConfig;
    bgoScoresByClient: Record<string, BgoDimensionScore[]>;
    implementationByClient: Record<string, ImplementationItem[]>;
    serviceHealthByClient: Record<string, ServiceHealthEntry[]>;
    workflowTasks: TeamWorkflowTask[];
    handoffAlerts: HandoffAlert[];
    communicationLogs: ClientCommunicationRecord[];
    radar37ByClient: Record<string, Radar37Snapshot>;
    auditLogs: AuditLogEntry[];
  };
  permissions: RolePermissions;
  clients: {
    id: string;
    name: string;
    domain: string;
    industry: string;
    managerName: string;
  }[];
  healthByClient: {
    client: {
      id: string;
      name: string;
      domain: string;
      industry: string;
      accountManager: string;
    };
    health: BlueprintHealthEvaluation;
  }[];
}

const TABS: { id: OpsTab; label: string }[] = [
  { id: "health", label: "3-Pillar & Service Health" },
  { id: "workflow", label: "Team Ops & Handoff Alerts" },
  { id: "comms", label: "Client Comms Governance" },
  { id: "audit", label: "Audit Trail & Config" },
];

const IMPL_STATUSES: ImplementationStatus[] = [
  "Not shared",
  "Shared with client",
  "Awaiting client approval",
  "Approved",
  "In progress",
  "Implemented",
  "Verified",
  "Rejected",
  "Not applicable",
];

const WORKFLOW_STAGES: WorkflowStage[] = [
  "Research",
  "Submitted for QC",
  "Approved",
  "Rejected",
  "Rework",
  "Execution",
  "Delivery verification",
  "Master SEP reconciliation",
];

function bandBadgeClass(band: BlueprintHealthEvaluation["band"]): string {
  switch (band) {
    case "green":
      return "bg-[#DCFCE7] text-[#16A34A] border-[#16A34A]/25";
    case "amber":
      return "bg-amber-100 text-amber-800 border-amber-300";
    case "orange":
      return "bg-orange-100 text-orange-800 border-orange-300";
    case "red":
      return "bg-[#FEE2E2] text-[#DC2626] border-[#DC2626]/25";
    default:
      return "bg-gray-100 text-[#6B7280] border-gray-300";
  }
}

export function OperationsHub({ initialData }: { initialData?: OpsPayload }) {
  const [data, setData] = useState<OpsPayload | null>(initialData ?? null);
  const [loading, setLoading] = useState(!initialData);
  const [tab, setTab] = useState<OpsTab>("health");
  const [clientId, setClientId] = useState("lakeview");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Add Implementation item form
  const [newImpl, setNewImpl] = useState({
    recommendation: "",
    category: "Technical" as ImplementationItem["category"],
    responsibleParty: "Client" as ResponsibleParty,
    status: "Shared with client" as ImplementationStatus,
    blocker: "",
  });

  // Add Workflow task form
  const [newTask, setNewTask] = useState({
    title: "",
    assigneeRole: "SEO Execution" as BlueprintRole,
    assigneeName: "Rohan S.",
    inMasterSep: true,
    chatDoneClaimed: false,
  });

  // Add Comm draft form
  const [newDraft, setNewDraft] = useState({
    channel: "Email" as "Email" | "Teams" | "Slack",
    subject: "",
    draftBody: "",
  });
  const [rawTeamsMsg, setRawTeamsMsg] = useState("");
  const [aiClassifyLoading, setAiClassifyLoading] = useState(false);
  const [aiDraftOpsLoading, setAiDraftOpsLoading] = useState(false);

  async function classifyTeamsUpdate() {
    if (!rawTeamsMsg.trim()) return;
    setAiClassifyLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "workflow_classify", clientId, chatMessage: rawTeamsMsg }),
      });
      const j = await res.json();
      if (res.ok && j.structured) {
        if (j.structured.clientId) setClientId(j.structured.clientId);
        setNewTask({
          ...newTask,
          title: j.structured.title || rawTeamsMsg.slice(0, 60),
          assigneeName: j.structured.assigneeName || newTask.assigneeName,
          inMasterSep: Boolean(j.structured.inMasterSep),
          chatDoneClaimed: Boolean(j.structured.chatDoneClaimed),
        });
        setMsg({
          ok: true,
          text: `${j.mode || "AI"} classified update → ${j.structured.summary}`,
        });
      } else {
        setMsg({ ok: false, text: j.error || "Could not classify Teams message." });
      }
    } finally {
      setAiClassifyLoading(false);
    }
  }

  async function draftCommsWithAi() {
    setAiDraftOpsLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "comms_draft",
          clientId,
          channel: newDraft.channel,
        }),
      });
      const j = await res.json();
      if (res.ok && j.text) {
        setNewDraft({
          ...newDraft,
          subject: j.subject || `Update for ${clientId}`,
          draftBody: j.text,
        });
        setMsg({
          ok: true,
          text: `Generated ${newDraft.channel} draft with ${j.mode || "Pulse Brain"} ($${Number(j.costUsd || 0).toFixed(4)}). Review and save for human approval.`,
        });
      }
    } finally {
      setAiDraftOpsLoading(false);
    }
  }

  const tabSlider = useSlidingIndicator<HTMLDivElement>(tab);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/blueprint");
      const json = (await res.json()) as OpsPayload;
      setData(json);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialData) refresh();
  }, [initialData]);

  async function postAction(payload: Record<string, unknown>, okText: string) {
    setMsg(null);
    const res = await fetch("/api/blueprint", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as OpsPayload & { error?: string };
    if (res.ok) {
      setData(json);
      setMsg({ ok: true, text: okText });
    } else {
      setMsg({ ok: false, text: json.error || "Operation blocked or failed" });
    }
  }

  if (loading || !data) {
    return (
      <div className="p-8 font-mono text-xs text-ink-faint">
        Loading 3-Pillar Health, Team Ops, &amp; Governance…
      </div>
    );
  }

  const activeHealthEntry =
    data.healthByClient.find((h) => h.client.id === clientId) ?? data.healthByClient[0];
  const bgoDims = data.ops.bgoScoresByClient[clientId] ?? [];
  const implItems = data.ops.implementationByClient[clientId] ?? [];
  const teamAlerts = data.ops.handoffAlerts.filter((a) => a.type !== "am_sla_breach");
  const unresolvedAlerts = teamAlerts.filter((a) => !a.resolved);

  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Operations & Governance"
        title="Team Ops & Account Governance"
        description="Execution delivery health, QC workflows, SEP reconciliation, and role permissions."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="inp w-auto py-1.5 pr-8 font-medium"
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={refresh} className="btn-ghost px-3 py-1.5 text-xs">
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        }
      />

      {/* 7-Role Access Selector */}
      <div className="card mb-5 flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-white">
            <ShieldCheck size={15} />
          </span>
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">
              Active Role View
            </div>
            <div className="mt-0.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
              <span className={data.permissions.canViewRetainer ? "text-[#16A34A]" : "text-ink-faint line-through"}>
                View Retainers
              </span>
              <span>·</span>
              <span className={data.permissions.canViewProfitability ? "text-[#16A34A]" : "text-ink-faint line-through"}>
                Profitability
              </span>
              <span>·</span>
              <span className={data.permissions.canApproveClientComms ? "text-[#16A34A]" : "text-ink-faint line-through"}>
                Approve Comms
              </span>
              <span>·</span>
              <span className={data.permissions.canGeneratePptx ? "text-[#16A34A]" : "text-ink-faint line-through"}>
                Export PPTX
              </span>
              <span>·</span>
              <span className={data.permissions.canViewAiCosts ? "text-[#16A34A]" : "text-ink-faint line-through"}>
                AI Cost Dashboard
              </span>
            </div>
          </div>
        </div>
        <select
          value={data.ops.activeRole}
          onChange={(e) =>
            postAction(
              { action: "set_role", role: e.target.value },
              `Switched active RBAC role view to "${e.target.value}".`
            )
          }
          className="inp w-auto py-1.5 font-mono text-xs font-semibold"
        >
          {BLUEPRINT_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {msg && (
        <div
          className={clsx(
            "mb-5 rounded-xl border px-4 py-2.5 font-mono text-xs",
            msg.ok
              ? "border-[#16A34A]/30 bg-[#DCFCE7]/50 text-[#16A34A]"
              : "border-[#DC2626]/30 bg-[#FEE2E2]/50 text-[#DC2626]"
          )}
        >
          {msg.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        ref={tabSlider.containerRef}
        className="relative mb-6 inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-paper-border bg-white p-1"
      >
        {tabSlider.rect.ready && (
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 z-0 rounded-lg bg-ink shadow-tactile-xs"
            style={{
              width: `${tabSlider.rect.width}px`,
              height: `${tabSlider.rect.height}px`,
              transform: `translate3d(${tabSlider.rect.left}px, ${tabSlider.rect.top}px, 0)`,
              transition:
                "transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1), width 280ms cubic-bezier(0.34, 1.56, 0.64, 1), height 280ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          />
        )}
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={tabSlider.setItemRef(t.id)}
            type="button"
            onClick={() => setTab(t.id)}
            className={clsx(
              "relative z-10 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors",
              tab === t.id
                ? tabSlider.rect.ready
                  ? "text-white"
                  : "bg-ink text-white"
                : "text-ink-soft hover:text-ink"
            )}
          >
            {t.label}
            {t.id === "workflow" && unresolvedAlerts.length > 0 && (
              <span className="ml-1.5 rounded-full bg-[#DC2626] px-1.5 py-0.5 font-mono text-[10px] text-white">
                {unresolvedAlerts.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: 3-PILLAR HEALTH */}
      {tab === "health" && activeHealthEntry && (
        <div className="space-y-6">
          {/* Portfolio Overview Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {data.healthByClient.map(({ client, health }) => (
              <button
                key={client.id}
                type="button"
                onClick={() => setClientId(client.id)}
                className={clsx(
                  "card p-4 text-left transition-all",
                  client.id === clientId
                    ? "border-[1.5px] border-ink shadow-[3px_3px_0px_#0A0A0A]"
                    : "hover:border-ink/40"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold">{client.name}</span>
                  <span
                    className={clsx(
                      "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                      bandBadgeClass(health.band)
                    )}
                  >
                    {health.overallScore !== null ? health.overallScore : "Insuff."}
                  </span>
                </div>
                <div className="mt-2 font-mono text-[11px] text-ink-faint">
                  SEO {health.seoHealth.score ?? "—"} · BGO {health.bgoAmHealth.score ?? "—"} · Impl{" "}
                  {health.implementationHealth.score ?? "—"}
                </div>
              </button>
            ))}
          </div>

          {/* Selected Client 3 Pillars Breakdown */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card bg-ink p-5 text-white">
              <div className="kicker text-white/60">Overall Account Health</div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-mono text-4xl font-bold tnum">
                  {activeHealthEntry.health.overallScore ?? "Insufficient Data"}
                </span>
                <span
                  className={clsx(
                    "rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold",
                    bandBadgeClass(activeHealthEntry.health.band)
                  )}
                >
                  {activeHealthEntry.health.bandLabel}
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-white/80">
                <strong>Reasoning:</strong> SEO ({activeHealthEntry.health.seoHealth.score ?? "N/A"}), Coordination ({activeHealthEntry.health.bgoAmHealth.score ?? "N/A"}), Implementation ({activeHealthEntry.health.implementationHealth.score ?? "N/A"}) — {activeHealthEntry.health.redDiagnosis}.
              </p>
              {activeHealthEntry.health.overallScore === null &&
                activeHealthEntry.health.provisionalScore !== null && (
                  <p className="mt-1.5 text-xs text-white/70">
                    Provisional score from available data: {activeHealthEntry.health.provisionalScore}.
                  </p>
                )}
              {activeHealthEntry.health.alerts.length > 0 && (
                <div className="mt-3 space-y-1 border-t border-white/15 pt-2.5 font-mono text-[11px] text-amber-300">
                  {activeHealthEntry.health.alerts.map((a, idx) => (
                    <div key={idx}>• {a}</div>
                  ))}
                </div>
              )}
            </div>

            <div className="card p-5">
              <div className="kicker">BGO / AM Coordination</div>
              <div className="mt-1 font-mono text-2xl font-bold tnum">
                {activeHealthEntry.health.bgoAmHealth.score ?? "Insufficient Data"}
              </div>
              <div className="mt-3 space-y-2.5">
                {bgoDims.map((d) => {
                  const scoreVal = d.score;
                  const dimReason =
                    scoreVal === null
                      ? "Awaiting coordination log data"
                      : scoreVal >= 85
                        ? "Consistent execution & follow-up closure"
                        : scoreVal >= 70
                          ? "Minor follow-up / approval lag"
                          : "Open client follow-up or approval backlog";
                  return (
                    <div key={d.key} className="rounded-lg border border-paper-border/70 bg-paper-soft/50 px-2.5 py-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-ink">{d.label}</span>
                        <span className="shrink-0 font-mono text-xs font-bold text-ink tnum">
                          {scoreVal !== null ? `${scoreVal}/100` : "N/A"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-ink-faint">{dimReason}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="card p-5">
              <div className="kicker">Implementation Health</div>
              <div className="mt-1 font-mono text-2xl font-bold tnum">
                {activeHealthEntry.health.implementationHealth.score ?? "Insufficient Data"}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl border border-paper-border bg-paper-soft p-3 font-mono text-xs">
                <div>
                  <div className="text-[10px] text-ink-faint">AGENCY DELIVERED</div>
                  <div className="font-bold text-[#16A34A]">
                    {activeHealthEntry.health.implementationHealth.agencyDeliveryPct ?? 0}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-ink-faint">CLIENT IMPLEMENTED</div>
                  <div className="font-bold text-ink">
                    {activeHealthEntry.health.implementationHealth.clientAdoptionPct ?? 0}%
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-xs text-ink-faint">
                Reasoning: {implItems.filter((i) => i.responsibleParty === "Agency" && i.status === "Verified").length} agency items verified · {implItems.filter((i) => i.responsibleParty === "Client" && (i.status === "Shared with client" || i.status === "Awaiting client approval")).length} pending client implementation/approval.
              </p>
            </div>
          </div>

          {/* Implementation Items Table & Add Form */}
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <Activity size={16} />
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Implementation &amp; Dependency Register ({activeHealthEntry.client.name})
              </h3>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-6">
              <input
                placeholder="Recommendation..."
                value={newImpl.recommendation}
                onChange={(e) => setNewImpl({ ...newImpl, recommendation: e.target.value })}
                className="inp py-1.5 text-xs sm:col-span-2"
              />
              <select
                value={newImpl.responsibleParty}
                onChange={(e) =>
                  setNewImpl({ ...newImpl, responsibleParty: e.target.value as ResponsibleParty })
                }
                className="inp py-1.5 text-xs"
              >
                <option value="Agency">Responsible: Agency</option>
                <option value="Client">Responsible: Client</option>
              </select>
              <select
                value={newImpl.status}
                onChange={(e) =>
                  setNewImpl({ ...newImpl, status: e.target.value as ImplementationStatus })
                }
                className="inp py-1.5 text-xs"
              >
                {IMPL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                placeholder="Blocker (optional)"
                value={newImpl.blocker}
                onChange={(e) => setNewImpl({ ...newImpl, blocker: e.target.value })}
                className="inp py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newImpl.recommendation.trim()) return;
                  postAction(
                    { action: "add_implementation", clientId, ...newImpl },
                    "Added implementation deliverable."
                  );
                  setNewImpl({ ...newImpl, recommendation: "", blocker: "" });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={13} /> Add Item
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pr-4">Recommendation</th>
                    <th className="py-2.5 pr-4">Category</th>
                    <th className="py-2.5 pr-4">Responsible</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Blocker / Owner</th>
                    <th className="py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {implItems.map((item) => (
                    <tr key={item.id} className="hover:bg-paper-soft">
                      <td className="py-3 pr-4 font-medium">{item.recommendation}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-faint">{item.category}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={clsx(
                            "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                            item.responsibleParty === "Client"
                              ? "border-amber-300 bg-amber-50 text-amber-800"
                              : "border-ink/20 bg-paper-soft text-ink"
                          )}
                        >
                          {item.responsibleParty}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          value={item.status}
                          onChange={(e) =>
                            postAction(
                              {
                                action: "update_implementation_status",
                                clientId,
                                id: item.id,
                                status: e.target.value,
                              },
                              `Updated status to "${e.target.value}".`
                            )
                          }
                          className="inp py-1 font-mono text-xs"
                        >
                          {IMPL_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4 text-xs text-ink-soft">
                        {item.blocker || item.clientOwner || "—"}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            postAction(
                              { action: "delete_implementation", clientId, id: item.id },
                              `Removed "${item.recommendation}".`
                            )
                          }
                          title="Remove item"
                          aria-label={`Remove ${item.recommendation}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-ink-faint transition-colors hover:border-[#DC2626]/30 hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {implItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-ink-faint">
                        No implementation items recorded for this client yet (pillar returns Insufficient Data).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Service Independent Health & Red Account Guardrail */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="kicker">Service-Wise Breakdown</div>
                <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
                  Per-Service Independent Scope &amp; Health ({activeHealthEntry.client.name})
                </h3>
              </div>
              <span className="rounded-full border border-ink/20 bg-paper-soft px-3 py-1 font-mono text-[11px] font-semibold">
                Account Diagnosis: {activeHealthEntry.health.redDiagnosis}
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(data.ops.serviceHealthByClient[clientId] ?? []).map((svc) => (
                <div
                  key={svc.service}
                  className="rounded-xl border border-paper-border bg-paper-soft/70 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">{svc.service}</span>
                    <span className="rounded-full border border-paper-border bg-white px-2 py-0.5 font-mono text-[10px] font-semibold">
                      {svc.healthScore !== null ? `${svc.healthScore}%` : "Insuff."}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-ink-soft">{svc.scopeSummary}</div>
                  <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-ink-faint">
                    <span>Owner: {svc.owner}</span>
                    <span>
                      {svc.deliveredQty}/{svc.plannedQty}
                    </span>
                  </div>
                </div>
              ))}
              {(data.ops.serviceHealthByClient[clientId] ?? []).length === 0 && (
                <div className="col-span-full text-xs text-ink-faint">
                  No individual service lines logged for this account yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEAM OPS & HANDOFF ALERTS */}
      {tab === "workflow" && (
        <div className="space-y-6">
          {/* Team Handoff & SEP Alerts (SLA moved to Client Health -> Performance) */}
          <div className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-[#DC2626]" />
                <h3 className="text-base font-bold tracking-[-0.02em]">
                  Team Handoff, QC &amp; SEP Reconciliation Alerts
                </h3>
              </div>
              <span className="font-mono text-xs text-ink-faint">
                {unresolvedAlerts.length} open
              </span>
            </div>
            <div className="mt-3 space-y-2">
              {teamAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={clsx(
                    "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5",
                    alert.resolved
                      ? "border-paper-border bg-paper-soft/50 opacity-60"
                      : "border-[#DC2626]/30 bg-[#FEE2E2]/25"
                  )}
                >
                  <div>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="rounded bg-ink px-1.5 py-0.5 text-[10px] uppercase text-white">
                        {alert.clientId}
                      </span>
                      <span className="font-semibold text-ink">{alert.owner}</span>
                      <span className="text-ink-faint">· {alert.type}</span>
                    </div>
                    <p className="mt-1 text-sm text-ink">{alert.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      postAction(
                        { action: "resolve_alert", id: alert.id },
                        alert.resolved ? "Reopened handoff alert." : "Marked handoff alert resolved."
                      )
                    }
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    <CheckCircle2 size={13} />
                    {alert.resolved ? "Reopen" : "Resolve"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Workflow Pipeline */}
          <div className="card p-5">
            <div className="flex items-center gap-2">
              <ClipboardCheck size={16} />
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Team Execution &amp; QC Pipeline (Auto-flags Chat Done Without SEP)
              </h3>
            </div>

            {/* AI Teams / Slack message triage */}
            <div className="mt-3 flex flex-col gap-2 rounded-xl border border-paper-border bg-paper-soft/70 p-3 sm:flex-row sm:items-center">
              <input
                value={rawTeamsMsg}
                onChange={(e) => setRawTeamsMsg(e.target.value)}
                placeholder="Paste raw Microsoft Teams / Slack update (e.g. '5 VIP Shaadi outreach links live, pending Master SEP update')..."
                className="inp flex-1 bg-white py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={classifyTeamsUpdate}
                disabled={aiClassifyLoading || !rawTeamsMsg.trim()}
                className="btn-ghost shrink-0 bg-white px-3 py-1.5 text-xs disabled:opacity-40"
              >
                <Sparkles size={13} /> {aiClassifyLoading ? "Classifying…" : "AI Classify Chat"}
              </button>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-6">
              <input
                placeholder="New task / deliverable title..."
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                className="inp py-1.5 text-xs sm:col-span-2"
              />
              <input
                placeholder="Assignee"
                value={newTask.assigneeName}
                onChange={(e) => setNewTask({ ...newTask, assigneeName: e.target.value })}
                className="inp py-1.5 text-xs"
              />
              <label className="flex items-center gap-1.5 rounded-xl border border-paper-border px-2.5 py-1.5 font-mono text-[11px]">
                <input
                  type="checkbox"
                  checked={newTask.inMasterSep}
                  onChange={(e) => setNewTask({ ...newTask, inMasterSep: e.target.checked })}
                />
                In Master SEP
              </label>
              <label className="flex items-center gap-1.5 rounded-xl border border-paper-border px-2.5 py-1.5 font-mono text-[11px]">
                <input
                  type="checkbox"
                  checked={newTask.chatDoneClaimed}
                  onChange={(e) => setNewTask({ ...newTask, chatDoneClaimed: e.target.checked })}
                />
                Done in Chat
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!newTask.title.trim()) return;
                  postAction(
                    { action: "add_workflow_task", clientId, ...newTask },
                    "Added workflow task (checked SEP reconciliation automatically)."
                  );
                  setNewTask({ ...newTask, title: "" });
                }}
                className="btn-primary py-1.5 text-xs"
              >
                <Plus size={13} /> Log Task
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                    <th className="py-2.5 pr-4">Deliverable</th>
                    <th className="py-2.5 pr-4">Client</th>
                    <th className="py-2.5 pr-4">Owner</th>
                    <th className="py-2.5 pr-4">Stage</th>
                    <th className="py-2.5 pr-4 text-center">Rework</th>
                    <th className="py-2.5">SEP Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {data.ops.workflowTasks.map((t) => (
                    <tr key={t.id} className="hover:bg-paper-soft">
                      <td className="py-3 pr-4 font-medium">{t.title}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-ink-faint">{t.clientId}</td>
                      <td className="py-3 pr-4 text-xs">{t.assigneeName} ({t.assigneeRole})</td>
                      <td className="py-3 pr-4">
                        <select
                          value={t.stage}
                          onChange={(e) =>
                            postAction(
                              { action: "update_workflow_stage", id: t.id, stage: e.target.value },
                              `Moved task to "${e.target.value}".`
                            )
                          }
                          className="inp py-1 font-mono text-xs"
                        >
                          {WORKFLOW_STAGES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4 text-center font-mono text-xs tnum">{t.reworkCount}</td>
                      <td className="py-3 font-mono text-xs">
                        {t.inMasterSep ? (
                          <span className="text-[#16A34A]">Synced</span>
                        ) : (
                          <span className="font-semibold text-[#DC2626]">Missing in SEP</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CLIENT COMMUNICATION GOVERNANCE */}
      {tab === "comms" && (
        <div className="space-y-6">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailCheck size={16} />
                <h3 className="text-base font-bold tracking-[-0.02em]">
                  Client Communication Log &amp; Mandatory Human Sign-Off
                </h3>
              </div>
              {!data.permissions.canApproveClientComms && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-mono text-[11px] text-amber-800">
                  <Lock size={11} /> Approval locked for {data.ops.activeRole}
                </span>
              )}
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-4">
              <select
                value={newDraft.channel}
                onChange={(e) =>
                  setNewDraft({ ...newDraft, channel: e.target.value as "Email" | "Teams" | "Slack" })
                }
                className="inp py-1.5 text-xs"
              >
                <option value="Email">Email</option>
                <option value="Teams">Microsoft Teams</option>
                <option value="Slack">Slack</option>
              </select>
              <input
                placeholder="Subject line..."
                value={newDraft.subject}
                onChange={(e) => setNewDraft({ ...newDraft, subject: e.target.value })}
                className="inp py-1.5 text-xs sm:col-span-3"
              />
              <textarea
                rows={3}
                placeholder="Draft message — type manually or click Draft with AI..."
                value={newDraft.draftBody}
                onChange={(e) => setNewDraft({ ...newDraft, draftBody: e.target.value })}
                className="inp text-xs sm:col-span-3"
              />
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={draftCommsWithAi}
                  disabled={aiDraftOpsLoading}
                  className="btn-ghost py-1.5 text-xs disabled:opacity-50"
                >
                  <Sparkles size={13} /> {aiDraftOpsLoading ? "Drafting…" : "Draft with AI"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!newDraft.subject.trim() || !newDraft.draftBody.trim()) return;
                    postAction(
                      { action: "add_comm_draft", clientId, ...newDraft },
                      "Saved draft awaiting human sign-off."
                    );
                    setNewDraft({ ...newDraft, subject: "", draftBody: "" });
                  }}
                  className="btn-primary py-1.5 text-xs"
                >
                  <Plus size={13} /> Save Draft
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {data.ops.communicationLogs.map((c) => (
                <div key={c.id} className="rounded-xl border border-paper-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-ink px-2 py-0.5 font-mono text-[10px] uppercase text-white">
                        {c.channel}
                      </span>
                      <span className="font-mono text-xs text-ink-faint">{c.clientId}</span>
                      <strong className="text-sm">{c.subject}</strong>
                    </div>
                    <span
                      className={clsx(
                        "rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold",
                        c.humanApproved
                          ? "border-[#16A34A]/25 bg-[#DCFCE7] text-[#16A34A]"
                          : "border-amber-300 bg-amber-50 text-amber-800"
                      )}
                    >
                      {c.status}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-soft">{c.draftBody}</p>
                  {!c.humanApproved && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={!data.permissions.canApproveClientComms}
                        onClick={() =>
                          postAction(
                            { action: "approve_comm", id: c.id },
                            `Draft approved for external dispatch by ${data.ops.activeRole}.`
                          )
                        }
                        className="btn-primary px-3.5 py-1.5 text-xs disabled:opacity-40"
                      >
                        Approve Draft for Send
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* TAB 4: AUDIT TRAIL & HEALTH BAND REFERENCE */}
      {tab === "audit" && (
        <div className="space-y-6">
          <div className="card p-5">
            <div className="kicker">Fixed Status Bands (System Policy)</div>
            <h3 className="mt-0.5 text-base font-bold tracking-[-0.02em]">
              Health Status Thresholds &amp; Reasoning Policy
            </h3>
            <p className="mt-1 text-xs text-ink-faint">
              Scores are locked to backend rules and synced SEP/KPI metrics. Missing inputs display Insufficient Data instead of zero.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#16A34A]/25 bg-[#DCFCE7]/60 px-3.5 py-2.5 font-mono text-xs text-[#16A34A]">
                <strong>Green (Healthy)</strong> · {data.ops.healthConfig.greenMin}–100
              </div>
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 font-mono text-xs text-amber-800">
                <strong>Amber (Watch)</strong> · {data.ops.healthConfig.amberMin}–{data.ops.healthConfig.greenMin - 1}
              </div>
              <div className="rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2.5 font-mono text-xs text-orange-800">
                <strong>Orange (At Risk)</strong> · {data.ops.healthConfig.orangeMin}–{data.ops.healthConfig.amberMin - 1}
              </div>
              <div className="rounded-xl border border-[#DC2626]/25 bg-[#FEE2E2]/70 px-3.5 py-2.5 font-mono text-xs text-[#DC2626]">
                <strong>Red (Critical)</strong> · 0–{data.ops.healthConfig.orangeMin - 1}
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="px-5 py-4">
              <h3 className="text-base font-bold tracking-[-0.02em]">
                Immutable Governance &amp; Change Audit Trail ({data.ops.auditLogs.length})
              </h3>
            </div>
            <div className="hairline" />
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-paper-line text-left font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                    <th className="px-5 py-2.5">Timestamp</th>
                    <th className="py-2.5 pr-4">User / Role</th>
                    <th className="py-2.5 pr-4">Account</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Prev → Updated</th>
                    <th className="px-5 py-2.5">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line">
                  {data.ops.auditLogs.map((a) => (
                    <tr key={a.id} className="hover:bg-paper-soft">
                      <td className="px-5 py-2.5 font-mono text-[11px] text-ink-faint">
                        {a.timestamp.slice(0, 19).replace("T", " ")}
                      </td>
                      <td className="py-2.5 pr-4 font-medium">{a.role}</td>
                      <td className="py-2.5 pr-4 font-mono text-ink-faint">{a.clientId}</td>
                      <td className="py-2.5 pr-4 font-medium">{a.action}</td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-ink-soft">
                        {a.previousValue} → <strong>{a.updatedValue}</strong>
                      </td>
                      <td className="px-5 py-2.5 font-mono text-[11px]">{a.approvalStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

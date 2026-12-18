import { NextResponse } from "next/server";
import { buildBlueprintPayload } from "@/lib/blueprintPayload";
import { type ImplementationItem, type ImplementationStatus, type ResponsibleParty } from "@/lib/blueprintHealth";
import {
  appendAuditLog,
  getRolePermissions,
  readOpsState,
  writeOpsState,
  type BlueprintOpsState,
  type BlueprintRole,
  type ServiceCatalogKey,
  type ServiceHealthEntry,
  type WorkflowStage,
} from "@/lib/opsStore";
import { inspectWorkbookHeaders, parseSepWorkbook, type SepColumnMapping } from "@/lib/sepParser";
import { parseWowMomWorkbook, summarizeWowMomReport, type ComparisonCadence } from "@/lib/wowMom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await buildBlueprintPayload();
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load blueprint data" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const ops = await readOpsState();

    // Multipart file upload (SEP or WOW/MOM workbook)
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const action = String(form.get("action") || "");
      const file = form.get("file") as File | null;
      const clientId = String(form.get("clientId") || "lakeview");

      if (!file) {
        return NextResponse.json({ error: "No workbook file provided." }, { status: 400 });
      }
      const buffer = Buffer.from(await file.arrayBuffer());

      if (action === "inspect_sep") {
        const inspection = inspectWorkbookHeaders(buffer);
        return NextResponse.json({ inspection, fileName: file.name });
      }

      if (action === "import_sep") {
        const mappingRaw = form.get("mapping");
        const mapping = mappingRaw
          ? (JSON.parse(String(mappingRaw)) as SepColumnMapping)
          : undefined;
        const snapshot = parseSepWorkbook({
          buffer,
          fileName: file.name,
          clientId,
          existingSnapshots: ops.sepSnapshots.map((s) => ({
            id: s.id,
            contentHash: s.contentHash,
          })),
          customMapping: mapping,
        });

        ops.sepSnapshots = [snapshot, ...ops.sepSnapshots].slice(0, 25);
        if (snapshot.momDeliverables.length > 0 && !snapshot.isDuplicateOfSnapshotId) {
          ops.momDeliverablesByClient[clientId] = snapshot.momDeliverables;
        }
        if (snapshot.keywords.length > 0 && !snapshot.isDuplicateOfSnapshotId) {
          ops.keywordsByClient[clientId] = snapshot.keywords.map((k) => ({
            keyword: k.keyword,
            pageType: k.pageType,
            searchVolume: k.searchVolume,
            currentRank: k.currentRank,
          }));
        }
        await writeOpsState(ops);
        return NextResponse.json({
          snapshot,
          ...(await buildBlueprintPayload()),
        });
      }

      if (action === "import_wow_mom") {
        const cadence = (String(form.get("cadence") || "WOW") === "MOM"
          ? "MOM"
          : "WOW") as ComparisonCadence;
        const report = parseWowMomWorkbook({
          buffer,
          clientId,
          cadence,
          currentPeriodLabel: String(form.get("currentPeriodLabel") || "") || undefined,
          previousPeriodLabel: String(form.get("previousPeriodLabel") || "") || undefined,
        });
        ops.wowMomReports = [report, ...ops.wowMomReports].slice(0, 20);
        await writeOpsState(ops);
        return NextResponse.json({
          report,
          ...(await buildBlueprintPayload()),
        });
      }

      return NextResponse.json({ error: `Unknown file action: ${action}` }, { status: 400 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");

    switch (action) {
      case "set_role": {
        const prev = ops.activeRole;
        const role = String(body.role || "") as BlueprintRole;
        ops.activeRole = role;
        appendAuditLog(ops, {
          user: role,
          role,
          clientId: "portfolio",
          action: "Switched active RBAC role view",
          previousValue: prev,
          updatedValue: role,
          source: "RBAC Switcher",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "update_health_config": {
        const permissions = getRolePermissions(ops.activeRole);
        if (!permissions.canEditHealthWeights) {
          return NextResponse.json(
            { error: `Role '${ops.activeRole}' cannot modify health weights or thresholds.` },
            { status: 403 }
          );
        }
        const prev = `${ops.healthConfig.performanceWeight}/${ops.healthConfig.serviceWeight}/${ops.healthConfig.coordinationWeight} (${ops.healthConfig.greenMin}/${ops.healthConfig.amberMin}/${ops.healthConfig.orangeMin})`;
        ops.healthConfig = {
          performanceWeight: Number(body.performanceWeight ?? ops.healthConfig.performanceWeight),
          serviceWeight: Number(body.serviceWeight ?? ops.healthConfig.serviceWeight),
          coordinationWeight: Number(body.coordinationWeight ?? ops.healthConfig.coordinationWeight),
          greenMin: Number(body.greenMin ?? ops.healthConfig.greenMin),
          amberMin: Number(body.amberMin ?? ops.healthConfig.amberMin),
          orangeMin: Number(body.orangeMin ?? ops.healthConfig.orangeMin),
        };
        const nextStr = `${ops.healthConfig.performanceWeight}/${ops.healthConfig.serviceWeight}/${ops.healthConfig.coordinationWeight} (${ops.healthConfig.greenMin}/${ops.healthConfig.amberMin}/${ops.healthConfig.orangeMin})`;
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId: "portfolio",
          action: "Updated health weights & band thresholds",
          previousValue: prev,
          updatedValue: nextStr,
          source: "Health Config",
          approvalStatus: "Approved",
        });
        break;
      }
      case "add_competitor": {
        const clientId = String(body.clientId || "lakeview");
        const domain = String(body.domain || "").trim();
        if (!domain) break;
        const list = ops.competitorsByClient[clientId] ?? [];
        ops.competitorsByClient[clientId] = [
          {
            id: `comp_${Date.now()}`,
            clientId,
            domain,
            dr: body.dr === "" || body.dr === null ? null : Number(body.dr),
            estOrganicTraffic:
              body.estOrganicTraffic === "" || body.estOrganicTraffic === null
                ? null
                : Number(body.estOrganicTraffic),
            referringDomains:
              body.referringDomains === "" || body.referringDomains === null
                ? null
                : Number(body.referringDomains),
            visibilityChangePct:
              body.visibilityChangePct === "" || body.visibilityChangePct === null
                ? null
                : Number(body.visibilityChangePct),
            source: "Ahrefs Manual Export",
            capturedAt: new Date().toISOString().slice(0, 10),
          },
          ...list,
        ];
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: "Added competitor benchmark",
          previousValue: "—",
          updatedValue: domain,
          source: "Validation Workbench",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "add_market_event": {
        const title = String(body.title || "").trim();
        if (!title) break;
        ops.marketEvents = [
          {
            id: `mkt_${Date.now()}`,
            date: String(body.date || new Date().toISOString().slice(0, 10)),
            category:
              (body.category as (typeof ops.marketEvents)[number]["category"]) ||
              "SERP Volatility",
            title,
            affectedIndustries: ["All"],
            severity: (body.severity as "high" | "medium" | "low") || "medium",
            notes: String(body.notes || ""),
          },
          ...ops.marketEvents,
        ];
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId: "portfolio",
          action: "Logged market / search intelligence event",
          previousValue: "—",
          updatedValue: title,
          source: "Market Intelligence",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "add_forecast_revision": {
        const clientId = String(body.clientId || "lakeview");
        const prevProj = Number(body.previousProjectedTraffic || 0);
        const revProj = Number(body.revisedProjectedTraffic || 0);
        const actual =
          body.actualObservedTraffic === "" ||
          body.actualObservedTraffic === null ||
          body.actualObservedTraffic === undefined
            ? null
            : Number(body.actualObservedTraffic);
        const errorPct =
          actual !== null && prevProj > 0
            ? Math.round((((actual - prevProj) / prevProj) * 100) * 10) / 10
            : null;
        const version = `v${ops.forecastRevisions.length + 1}.0`;
        ops.forecastRevisions = [
          {
            id: `frev_${Date.now()}`,
            clientId,
            version,
            cadence:
              body.cadence === "Monthly Consolidated"
                ? "Monthly Consolidated"
                : "Twice-Monthly Check",
            previousProjectedTraffic: prevProj,
            revisedProjectedTraffic: revProj,
            actualObservedTraffic: actual,
            errorPct,
            confirmedObservations: String(body.confirmedObservation || "")
              ? [String(body.confirmedObservation)]
              : ["Reviewed performance & delivery before revision"],
            supportingEvidence: String(body.supportingEvidence || "")
              ? [String(body.supportingEvidence)]
              : [],
            contradictoryEvidence: String(body.contradictoryEvidence || "")
              ? [String(body.contradictoryEvidence)]
              : [],
            missingInformation: [],
            confidenceLevel: (body.confidenceLevel as "High" | "Medium" | "Low") || "Medium",
            revisionReason: String(body.revisionReason || "Calibrated with validation evidence."),
            correctiveAction: String(body.correctiveAction || "Monitor next twice-monthly window."),
            preservedPriorModel: true,
            createdAt: new Date().toISOString(),
          },
          ...ops.forecastRevisions,
        ];
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: `Created forecast revision ${version}`,
          previousValue: `${prevProj}`,
          updatedValue: `${revProj}`,
          source: "6-Step Forecast Validation",
          approvalStatus: "Approved",
        });
        break;
      }
      case "add_custom_wow_mom": {
        const clientId = String(body.clientId || "lakeview");
        const cadence = (body.cadence === "MOM" ? "MOM" : "WOW") as ComparisonCadence;
        const previousPeriodLabel = String(body.previousPeriodLabel || "Previous Period");
        const currentPeriodLabel = String(body.currentPeriodLabel || "Current Period");
        const metrics = Array.isArray(body.kpis)
          ? (body.kpis as {
              metric: string;
              section?: "Overall" | "Branded vs Non-Branded" | "Blog" | "AI & LLM" | "Authority & Tech";
              unit?: "count" | "pct" | "rank" | "seconds" | "score";
              previousValue: number | null;
              currentValue: number | null;
              invertTrend?: boolean;
            }[])
          : [];
        const existingBase = ops.wowMomReports.find((r) => r.clientId === clientId);
        const report = summarizeWowMomReport({
          id: `custom_${cadence.toLowerCase()}_${clientId}_${Date.now()}`,
          clientId,
          cadence,
          currentPeriodLabel,
          previousPeriodLabel,
          kpis: metrics.map((m) => ({
            metric: m.metric,
            section: m.section ?? "Overall",
            unit: m.unit ?? "count",
            previousValue: m.previousValue,
            currentValue: m.currentValue,
            invertTrend: m.invertTrend,
          })),
          queries: existingBase?.queries ?? [],
          pages: existingBase?.pages ?? [],
          genAiRows: existingBase?.genAiRows ?? [],
        });
        ops.wowMomReports = [report, ...ops.wowMomReports].slice(0, 25);
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: `Saved Custom ${cadence} Comparison`,
          previousValue: previousPeriodLabel,
          updatedValue: currentPeriodLabel,
          source: "WOW/MOM Custom Toggle",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "add_service_health": {
        const clientId = String(body.clientId || "lakeview");
        const service = String(body.service || "Google Merchant Center") as ServiceCatalogKey;
        const planned = Math.max(0, Number(body.plannedQty || 4));
        const delivered = Math.max(0, Number(body.deliveredQty || 4));
        const pct = planned > 0 ? Math.min(100, Math.round((delivered / planned) * 100)) : null;
        const status: ServiceHealthEntry["status"] =
          pct === null
            ? "Insufficient Data"
            : pct >= 85
            ? "Healthy"
            : pct >= 70
            ? "Watch"
            : "At Risk";
        const list = ops.serviceHealthByClient[clientId] ?? [];
        ops.serviceHealthByClient[clientId] = [
          {
            service,
            owner: String(body.owner || "Service Owner"),
            scopeSummary: String(body.scopeSummary || "Monthly scope"),
            plannedQty: planned,
            deliveredQty: delivered,
            healthScore: pct,
            status,
          },
          ...list.filter((s) => s.service !== service),
        ];
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: `Updated service line: ${service}`,
          previousValue: "—",
          updatedValue: `${delivered}/${planned} (${pct ?? "N/A"}%)`,
          source: "Service Health",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "update_bgo_score": {
        const clientId = String(body.clientId || "lakeview");
        const key = String(body.key || "");
        const score = body.score === null ? null : Number(body.score);
        const list = ops.bgoScoresByClient[clientId] ?? [];
        ops.bgoScoresByClient[clientId] = list.map((d) =>
          d.key === key ? { ...d, score } : d
        );
        break;
      }
      case "add_implementation": {
        const clientId = String(body.clientId || "lakeview");
        const item: ImplementationItem = {
          id: `imp_${Date.now()}`,
          clientId,
          recommendation: String(body.recommendation || "SEO Recommendation"),
          category: (body.category as ImplementationItem["category"]) || "Technical",
          recommendedDate: new Date().toISOString().slice(0, 10),
          deliveredDate: body.status === "Not shared" ? null : new Date().toISOString().slice(0, 10),
          responsibleParty: (body.responsibleParty as ResponsibleParty) || "Agency",
          clientOwner: body.clientOwner ? String(body.clientOwner) : undefined,
          status: (body.status as ImplementationStatus) || "Shared with client",
          blocker: body.blocker ? String(body.blocker) : undefined,
        };
        ops.implementationByClient[clientId] = [
          item,
          ...(ops.implementationByClient[clientId] ?? []),
        ];
        break;
      }
      case "update_implementation_status": {
        const clientId = String(body.clientId || "lakeview");
        const id = String(body.id || "");
        const status = String(body.status || "") as ImplementationStatus;
        ops.implementationByClient[clientId] = (
          ops.implementationByClient[clientId] ?? []
        ).map((item) =>
          item.id === id
            ? {
                ...item,
                status,
                verificationDate:
                  status === "Verified" ? new Date().toISOString().slice(0, 10) : item.verificationDate,
              }
            : item
        );
        break;
      }
      case "delete_implementation": {
        const clientId = String(body.clientId || "lakeview");
        const id = String(body.id || "");
        const prevList = ops.implementationByClient[clientId] ?? [];
        const target = prevList.find((item) => item.id === id);
        ops.implementationByClient[clientId] = prevList.filter((item) => item.id !== id);
        if (target) {
          appendAuditLog(ops, {
            user: ops.activeRole,
            role: ops.activeRole,
            clientId,
            action: "Removed implementation deliverable",
            previousValue: target.recommendation,
            updatedValue: "Deleted",
            source: "Implementation Register",
            approvalStatus: "System Logged",
          });
        }
        break;
      }
      case "update_workflow_stage": {
        const id = String(body.id || "");
        const stage = String(body.stage || "") as WorkflowStage;
        const inMasterSep =
          typeof body.inMasterSep === "boolean" ? body.inMasterSep : undefined;
        ops.workflowTasks = ops.workflowTasks.map((t) => {
          if (t.id !== id) return t;
          const reworkCount = stage === "Rework" ? t.reworkCount + 1 : t.reworkCount;
          return {
            ...t,
            stage,
            reworkCount,
            inMasterSep: inMasterSep ?? t.inMasterSep,
            updatedAt: new Date().toISOString(),
          };
        });
        break;
      }
      case "add_workflow_task": {
        const taskTitle = String(body.title || "").trim();
        if (!taskTitle) break;
        const inMasterSep = Boolean(body.inMasterSep);
        const chatDoneClaimed = Boolean(body.chatDoneClaimed);
        const clientId = String(body.clientId || "lakeview");
        const assigneeName = String(body.assigneeName || "SEO Specialist");
        const newId = `wf_${Date.now()}`;
        ops.workflowTasks = [
          {
            id: newId,
            clientId,
            title: taskTitle,
            assigneeRole: (body.assigneeRole as BlueprintRole) || "SEO Execution",
            assigneeName,
            stage: (body.stage as WorkflowStage) || "Research",
            dueDate: String(body.dueDate || new Date().toISOString().slice(0, 10)),
            reworkCount: 0,
            inMasterSep,
            chatDoneClaimed,
            updatedAt: new Date().toISOString(),
          },
          ...ops.workflowTasks,
        ];
        // Automated handoff rule: claimed done in chat but missing from SEP
        if (chatDoneClaimed && !inMasterSep) {
          ops.handoffAlerts = [
            {
              id: `alert_${Date.now()}`,
              clientId,
              type: "chat_done_unverified",
              severity: "high",
              message: `"${taskTitle}" marked done in chat but missing from Master SEP deliverable register.`,
              owner: assigneeName,
              resolved: false,
              detectedAt: new Date().toISOString(),
            },
            ...ops.handoffAlerts,
          ];
        }
        break;
      }
      case "resolve_alert": {
        const id = String(body.id || "");
        ops.handoffAlerts = ops.handoffAlerts.map((a) =>
          a.id === id ? { ...a, resolved: !a.resolved } : a
        );
        break;
      }
      case "approve_comm": {
        const permissions = getRolePermissions(ops.activeRole);
        if (!permissions.canApproveClientComms) {
          return NextResponse.json(
            { error: `Role '${ops.activeRole}' cannot approve external client communications.` },
            { status: 403 }
          );
        }
        const id = String(body.id || "");
        ops.communicationLogs = ops.communicationLogs.map((c) =>
          c.id === id
            ? {
                ...c,
                humanApproved: true,
                approvedBy: ops.activeRole,
                status: "Approved & Queued",
              }
            : c
        );
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId: ops.communicationLogs.find((c) => c.id === id)?.clientId ?? "portfolio",
          action: "Approved client communication draft",
          previousValue: "Draft (Awaiting Human Approval)",
          updatedValue: "Approved & Queued",
          source: "Communication Governance",
          approvalStatus: "Approved",
        });
        break;
      }
      case "add_comm_draft": {
        const clientId = String(body.clientId || "lakeview");
        ops.communicationLogs = [
          {
            id: `comm_${Date.now()}`,
            clientId,
            channel: (body.channel as "Email" | "Teams" | "Slack") || "Email",
            subject: String(body.subject || "Client Update Draft"),
            draftBody: String(body.draftBody || ""),
            humanApproved: false,
            status: "Draft (Awaiting Human Approval)",
          },
          ...ops.communicationLogs,
        ];
        // Log zero-token rule-based draft creation
        ops.aiUsageLogs = [
          {
            id: `ai_${Date.now()}`,
            provider: "Deterministic Engine",
            model: "rule-template-v1",
            operation: "Client Communication Draft",
            clientId,
            inputTokens: 0,
            outputTokens: 0,
            costUsd: 0,
            cacheHit: true,
            fallbackUsed: true,
            timestamp: new Date().toISOString(),
          },
          ...ops.aiUsageLogs,
        ].slice(0, 50);
        break;
      }
      case "add_keyword": {
        const clientId = String(body.clientId || "lakeview");
        const keyword = String(body.keyword || "").trim();
        if (!keyword) break;
        const existing = ops.keywordsByClient[clientId] ?? [];
        ops.keywordsByClient[clientId] = [
          {
            keyword,
            pageType: (body.pageType as "Pillar" | "Blog" | "Category" | "Other") || "Pillar",
            searchVolume:
              body.searchVolume === null || body.searchVolume === ""
                ? null
                : Number(body.searchVolume),
            currentRank: body.currentRank as string | number | null,
            hasAiOverview: Boolean(body.hasAiOverview),
          },
          ...existing,
        ];
        break;
      }
      case "update_authority": {
        const clientId = String(body.clientId || "lakeview");
        const prev = ops.authorityByClient[clientId] ?? {
          da: null,
          dr: null,
          spamScore: null,
          referringDomains: null,
          pageSpeedMobile: null,
          pageSpeedDesktop: null,
        };
        ops.authorityByClient[clientId] = {
          ...prev,
          da: body.da === "" || body.da === null ? prev.da : Number(body.da),
          dr: body.dr === "" || body.dr === null ? prev.dr : Number(body.dr),
          pageSpeedMobile:
            body.pageSpeedMobile === "" || body.pageSpeedMobile === null
              ? prev.pageSpeedMobile
              : Number(body.pageSpeedMobile),
          pageSpeedDesktop:
            body.pageSpeedDesktop === "" || body.pageSpeedDesktop === null
              ? prev.pageSpeedDesktop
              : Number(body.pageSpeedDesktop),
        };
        break;
      }
      case "update_ai_budget": {
        ops.aiBudgetMonthlyUsd = Math.max(0, Number(body.budgetUsd ?? ops.aiBudgetMonthlyUsd));
        ops.aiFallbackEnabled = Boolean(body.fallbackEnabled ?? ops.aiFallbackEnabled);
        break;
      }
      case "update_relationship_kpis": {
        const clientId = String(body.clientId || "");
        if (!clientId) break;
        const tracking = body.tracking as BlueprintOpsState["relationshipByClient"] extends
          | Record<string, infer V>
          | undefined
          ? V
          : never;
        if (!ops.relationshipByClient) ops.relationshipByClient = {};
        ops.relationshipByClient[clientId] = tracking;
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: "Updated Relationship Health KPIs & KRAs",
          previousValue: "Previous reading",
          updatedValue: `${tracking.sentiment} sentiment · ${tracking.stability}`,
          source: "Health Framework",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "update_communication_kpis": {
        const clientId = String(body.clientId || "");
        if (!clientId) break;
        const tracking = body.tracking as BlueprintOpsState["communicationByClient"] extends
          | Record<string, infer V>
          | undefined
          ? V
          : never;
        if (!ops.communicationByClient) ops.communicationByClient = {};
        ops.communicationByClient[clientId] = tracking;
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: "Updated Communication SLA & KRA counters",
          previousValue: "Previous SLA counters",
          updatedValue: `${tracking.queriesResolvedInSla}/${tracking.queriesTotal} SLA · ${tracking.followUpsOnTime}/${tracking.followUpsDue} follow-ups`,
          source: "Health Framework",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "update_brand_regex": {
        const clientId = String(body.clientId || "");
        const pattern = String(body.pattern || "").trim();
        if (!clientId || !pattern) break;
        try {
          new RegExp(pattern, "i");
        } catch {
          return NextResponse.json({ error: "Invalid regular expression syntax." }, { status: 400 });
        }
        if (!ops.brandRegexByClient) ops.brandRegexByClient = {};
        const prev = ops.brandRegexByClient[clientId];
        const nextVersionNum = prev?.version
          ? Number(prev.version.replace(/[^0-9.]/g, "")) + 0.1
          : 1.4;
        const version = `v${nextVersionNum.toFixed(1)}`;
        ops.brandRegexByClient[clientId] = {
          pattern,
          version,
          updatedAt: new Date().toISOString().slice(0, 10),
          source: "SAP Master Sheet (Live Edit)",
        };
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: "Updated SAP branded-query exclusion regex",
          previousValue: prev?.pattern ?? "Default SAP regex",
          updatedValue: `${pattern} (${version})`,
          source: "Forecasting Engine",
          approvalStatus: "System Logged",
        });
        break;
      }
      case "update_kpi_targets": {
        const clientId = String(body.clientId || "");
        if (!clientId) break;
        const toNullNum = (v: unknown): number | null => {
          if (v === null || v === undefined || v === "") return null;
          const n = Number(v);
          return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
        };
        if (!ops.kpiTargetsByClient) ops.kpiTargetsByClient = {};
        const targets = {
          nonBrandedClicks6mTarget: toNullNum(body.nonBrandedClicks6mTarget),
          mozDa6mTarget: toNullNum(body.mozDa6mTarget),
          ahrefsDr6mTarget: toNullNum(body.ahrefsDr6mTarget),
          aiVisibilityScoreTarget: toNullNum(body.aiVisibilityScoreTarget),
          aiCitationsTarget: toNullNum(body.aiCitationsTarget),
          aioKeywordsTarget: toNullNum(body.aioKeywordsTarget),
          llmReferrals6mTarget: toNullNum(body.llmReferrals6mTarget),
          top20KeywordsTarget: toNullNum(body.top20KeywordsTarget),
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        ops.kpiTargetsByClient[clientId] = targets;
        appendAuditLog(ops, {
          user: ops.activeRole,
          role: ops.activeRole,
          clientId,
          action: "Updated KPI forecast targets vs baseline",
          previousValue: "Previous target profile",
          updatedValue: `NB Clicks: ${targets.nonBrandedClicks6mTarget ?? "Auto"} · DA/DR: ${targets.mozDa6mTarget ?? "Auto"}/${targets.ahrefsDr6mTarget ?? "Auto"} · Top20: ${targets.top20KeywordsTarget ?? "Auto"}`,
          source: "Forecasting Window",
          approvalStatus: "System Logged",
        });
        break;
      }
      default:
        return NextResponse.json({ error: `Unsupported action: ${action}` }, { status: 400 });
    }

    await writeOpsState(ops);
    const payload = await buildBlueprintPayload();
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update blueprint state" },
      { status: 500 }
    );
  }
}

import { notFound } from "next/navigation";
import { getClient, getManagers, getOutcomes } from "@/lib/store";
import { getRolePermissions, readOpsState } from "@/lib/opsStore";
import { readScopeStore, getClientScopeSummaryMap } from "@/lib/scopeStore";
import { readGoogleSheetsConfig } from "@/lib/googleSheetsLive";
import { REDDIT_PERFORMANCE_BY_CLIENT } from "@/lib/data/sepDetails";
import { getClientDomain } from "@/lib/domains";
import {
  computeBlueprintHealth,
  computeImplementationHealth,
} from "@/lib/blueprintHealth";
import {
  createDefaultCommunicationTracking,
  createDefaultRelationshipTracking,
} from "@/lib/healthFramework";
import {
  computeHealth,
  computeWorkload,
  computeGaps,
  clientOpportunities,
  forecastClient,
  performanceScore,
  type OpportunityContext,
} from "@/lib/engine";
import type { Client } from "@/lib/types";
import {
  HealthPillarDetailView,
  type HealthPillarKey,
} from "@/components/HealthPillarDetailView";

const VALID_PILLARS: readonly HealthPillarKey[] = [
  "performance",
  "relationship",
  "delivery",
  "communication",
  "commercial",
] as const;

export const dynamic = "force-dynamic";

export default async function ClientHealthPillarPage({
  params,
}: {
  params: { id: string; pillar: string };
}) {
  const pillar = params.pillar.toLowerCase() as HealthPillarKey;
  if (!VALID_PILLARS.includes(pillar)) notFound();

  const [client, managers, outcomes, ops, scopeStore, scopeMap, sheetsCfg] =
    await Promise.all([
      getClient(params.id),
      getManagers(),
      getOutcomes(),
      readOpsState(),
      readScopeStore(),
      getClientScopeSummaryMap("2026-12"),
      readGoogleSheetsConfig(),
    ]);

  if (!client) notFound();

  const sheetMap = sheetsCfg.mappings[client.id];
  const hydratedClient: Client = {
    ...client,
    domain: getClientDomain(client) || undefined,
    competitors:
      client.competitors ??
      (ops.competitorsByClient[client.id] ?? []).map((c) => c.domain),
    dataSources: {
      ga4: client.dataSources?.ga4 ?? null,
      gsc: client.dataSources?.gsc ?? null,
      sheet: client.dataSources?.sheet ?? sheetMap?.lastSheetTitle ?? null,
      driveFolderId:
        client.dataSources?.driveFolderId ?? sheetMap?.driveFolderId ?? null,
      driveFolderUrl:
        client.dataSources?.driveFolderUrl ?? sheetMap?.driveFolderUrl ?? null,
      sheetId: client.dataSources?.sheetId ?? (sheetMap?.spreadsheetId || null),
      sheetUrl: client.dataSources?.sheetUrl ?? sheetMap?.spreadsheetUrl ?? null,
    },
  };

  const clientScopeSummary = scopeMap[client.id] ?? null;
  const scopeItems = scopeStore.items.filter(
    (i) => i.clientId === client.id && i.period === "2026-12"
  );
  const scopeImplementations = scopeStore.implementations.filter(
    (i) => i.clientId === client.id
  );
  const competitors = ops.competitorsByClient[client.id] ?? [];
  const authority = ops.authorityByClient[client.id] ?? null;
  const keywords = ops.keywordsByClient[client.id] ?? [];
  const radar37 = ops.radar37ByClient[client.id] ?? null;
  const wowMomReports = ops.wowMomReports.filter(
    (r) => r.clientId === client.id
  );
  const serviceHealth = ops.serviceHealthByClient[client.id] ?? [];
  const bgoDimensions = ops.bgoScoresByClient[client.id] ?? [];
  const implementationItems = ops.implementationByClient[client.id] ?? [];
  const implementationSummary = computeImplementationHealth(implementationItems);
  const workflowTasks = ops.workflowTasks.filter(
    (w) => w.clientId === client.id
  );
  const handoffAlerts = ops.handoffAlerts.filter(
    (a) => a.clientId === client.id
  );
  const communicationLogs = ops.communicationLogs.filter(
    (d) => d.clientId === client.id
  );
  const auditLogs = ops.auditLogs
    .filter((a) => a.clientId === client.id)
    .slice(0, 15);
  const reddit = REDDIT_PERFORMANCE_BY_CLIENT[client.id] ?? null;
  const clientOutcomes = outcomes
    .filter((o) => o.clientId === client.id)
    .slice(0, 12);

  const oppContext: OpportunityContext = {
    competitors,
    authority,
    keywords,
    scopeSummary: clientScopeSummary ?? undefined,
  };

  const forecast = forecastClient(hydratedClient);
  const health = computeHealth(
    hydratedClient,
    forecast,
    clientScopeSummary?.deliveryHealthPct
  );
  const workload = computeWorkload(
    hydratedClient,
    clientScopeSummary ?? undefined
  );
  const gaps = computeGaps(hydratedClient);
  const opportunities = clientOpportunities(
    hydratedClient,
    health.band,
    oppContext
  );
  const seoScore = performanceScore(hydratedClient, forecast);
  const blueprintHealth = computeBlueprintHealth({
    clientId: client.id,
    seoScore,
    bgoDimensions,
    implementationItems,
    config: ops.healthConfig,
  });

  const canViewRetainer = getRolePermissions(ops.activeRole).canViewRetainer;
  const relationshipTracking =
    ops.relationshipByClient?.[client.id] ??
    createDefaultRelationshipTracking(hydratedClient.manager.relationship);
  const communicationTracking =
    ops.communicationByClient?.[client.id] ??
    createDefaultCommunicationTracking(hydratedClient.manager.communication);

  return (
    <HealthPillarDetailView
      pillar={pillar}
      client={hydratedClient}
      managers={managers}
      canViewRetainer={canViewRetainer}
      activeRole={ops.activeRole}
      relationshipTracking={relationshipTracking}
      communicationTracking={communicationTracking}
      health={health}
      forecast={forecast}
      workload={workload}
      gaps={gaps}
      opportunities={opportunities}
      blueprintHealth={blueprintHealth}
      scopeSummary={clientScopeSummary}
      scopeItems={scopeItems}
      scopeImplementations={scopeImplementations}
      wowMomReports={wowMomReports}
      radar37={radar37}
      reddit={reddit}
      authority={authority}
      keywords={keywords}
      serviceHealth={serviceHealth}
      bgoDimensions={bgoDimensions}
      implementationItems={implementationItems}
      implementationSummary={implementationSummary}
      workflowTasks={workflowTasks}
      handoffAlerts={handoffAlerts}
      communicationLogs={communicationLogs}
      competitors={competitors}
      auditLogs={auditLogs}
      outcomes={clientOutcomes}
    />
  );
}

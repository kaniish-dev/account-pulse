import { notFound } from "next/navigation";
import { getClient, getManagers } from "@/lib/store";
import { getRolePermissions, readOpsState } from "@/lib/opsStore";
import { readGoogleSheetsConfig } from "@/lib/googleSheetsLive";
import { getClientScopeSummaryMap, readScopeStore } from "@/lib/scopeStore";
import { getClientDomain } from "@/lib/domains";
import { ClientDetail, type ClientScopeDeliverySummary } from "@/components/ClientDetail";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ClientPage({ params }: { params: { id: string } }) {
  const [client, managers, ops, sheetsCfg, scopeMap, scopeStore] = await Promise.all([
    getClient(params.id),
    getManagers(),
    readOpsState(),
    readGoogleSheetsConfig(),
    getClientScopeSummaryMap("2026-12"),
    readScopeStore(),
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
      driveFolderId: client.dataSources?.driveFolderId ?? sheetMap?.driveFolderId ?? null,
      driveFolderUrl: client.dataSources?.driveFolderUrl ?? sheetMap?.driveFolderUrl ?? null,
      sheetId: client.dataSources?.sheetId ?? (sheetMap?.spreadsheetId || null),
      sheetUrl: client.dataSources?.sheetUrl ?? sheetMap?.spreadsheetUrl ?? null,
    },
  };

  const clientScope = scopeMap[client.id];
  const clientScopeItems = scopeStore.items.filter(
    (i) => i.clientId === client.id && i.period === "2026-12" && i.status !== "Not Applicable"
  );

  const scopeDeliverySummary: ClientScopeDeliverySummary | undefined = clientScope
    ? {
        deliveryHealthPct: clientScope.deliveryHealthPct,
        totalItems: clientScope.totalItems,
        completedTotal: clientScope.completedTotal,
        plannedTotal: clientScope.plannedTotal,
        underDeliveredCount: clientScope.underDeliveredCount,
        onTargetCount: clientScope.onTargetCount,
        overDeliveredCount: clientScope.overDeliveredCount,
        byService: Object.entries(clientScope.byService)
          .filter(([, row]) => row.items > 0)
          .map(([service, row]) => ({
            service,
            completed: row.completed,
            planned: row.planned,
            pct: row.completionRatePct,
          })),
        laggingTasks: clientScopeItems
          .filter(
            (i) =>
              typeof i.plannedQuantity === "number" &&
              i.plannedQuantity > 0 &&
              (i.completedQuantity ?? 0) < i.plannedQuantity
          )
          .slice(0, 3)
          .map((i) => `${i.activityName} (${i.completedQuantity ?? 0}/${i.plannedQuantity})`),
      }
    : undefined;

  const canViewRetainer = getRolePermissions(ops.activeRole).canViewRetainer;

  return (
    <ClientDetail
      client={hydratedClient}
      managers={managers}
      canViewRetainer={canViewRetainer}
      activeRole={ops.activeRole}
      scopeDeliverySummary={scopeDeliverySummary}
      scopeSummary={clientScope}
      oppContext={{
        competitors: ops.competitorsByClient[client.id] ?? [],
        authority: ops.authorityByClient[client.id] ?? null,
        keywords: ops.keywordsByClient[client.id] ?? [],
        scopeSummary: clientScope ?? undefined,
      }}
    />
  );
}

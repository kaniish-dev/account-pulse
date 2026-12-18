import { getClients, getManagers } from "@/lib/store";
import { getRolePermissions, readOpsState } from "@/lib/opsStore";
import { readGoogleSheetsConfig } from "@/lib/googleSheetsLive";
import { getClientDomain } from "@/lib/domains";
import { PageHeader } from "@/components/PageHeader";
import { Onboarding } from "@/components/Onboarding";
import type { Client } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: { edit?: string };
}) {
  const [managers, clients, ops, sheetsCfg] = await Promise.all([
    getManagers(),
    getClients(),
    readOpsState(),
    readGoogleSheetsConfig(),
  ]);

  const editId = searchParams?.edit?.trim();
  const found = editId ? clients.find((c) => c.id === editId) : undefined;
  const sheetMap = found ? sheetsCfg.mappings[found.id] : undefined;
  const initialClient: Client | undefined = found
    ? {
        ...found,
        domain: getClientDomain(found) || undefined,
        competitors:
          found.competitors ??
          (ops.competitorsByClient[found.id] ?? []).map((c) => c.domain),
        dataSources: {
          ga4: found.dataSources?.ga4 ?? null,
          gsc: found.dataSources?.gsc ?? null,
          sheet: found.dataSources?.sheet ?? sheetMap?.lastSheetTitle ?? null,
          driveFolderId: found.dataSources?.driveFolderId ?? sheetMap?.driveFolderId ?? null,
          driveFolderUrl: found.dataSources?.driveFolderUrl ?? sheetMap?.driveFolderUrl ?? null,
          sheetId: found.dataSources?.sheetId ?? (sheetMap?.spreadsheetId || null),
          sheetUrl: found.dataSources?.sheetUrl ?? sheetMap?.spreadsheetUrl ?? null,
        },
      }
    : undefined;

  const canViewRetainer = getRolePermissions(ops.activeRole).canViewRetainer;

  return (
    <div>
      <PageHeader
        kicker={initialClient ? "Project Details" : "Onboarding"}
        title={initialClient ? `Edit ${initialClient.name}` : "Add a client"}
        description={
          initialClient
            ? "Update project details, domain, competitor list, monthly scope, add-ons, and data sources."
            : "Configure client details, domain & competitors, monthly scope, add-ons, and live data sources."
        }
      />
      <Onboarding
        key={initialClient?.id ?? "new"}
        managers={managers}
        initialClient={initialClient}
        canViewRetainer={canViewRetainer}
        activeRole={ops.activeRole}
        existingClients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          domain: getClientDomain(c) || undefined,
        }))}
      />
    </div>
  );
}

import { ReportsHub } from "@/components/ReportsHub";
import { buildBlueprintPayload } from "@/lib/blueprintPayload";
import { getGoogleSheetsIntegrationSummary, readGoogleSheetsConfig } from "@/lib/googleSheetsLive";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const [initialData, sheetsSummary, sheetsConfig] = await Promise.all([
    buildBlueprintPayload(),
    getGoogleSheetsIntegrationSummary(),
    readGoogleSheetsConfig(),
  ]);
  return (
    <ReportsHub
      initialData={initialData}
      initialSheets={{
        ...sheetsSummary,
        mappings: sheetsConfig.mappings,
      }}
    />
  );
}

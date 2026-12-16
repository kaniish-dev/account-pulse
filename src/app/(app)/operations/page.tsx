import { OperationsHub } from "@/components/OperationsHub";
import { buildBlueprintPayload } from "@/lib/blueprintPayload";

export const dynamic = "force-dynamic";

export default async function OperationsPage() {
  const initialData = await buildBlueprintPayload({ lite: "operations" });
  return <OperationsHub initialData={initialData} />;
}

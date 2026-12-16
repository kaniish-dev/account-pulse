import { getClients, getManagers } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { ScopeManager } from "@/components/ScopeManager";

export const dynamic = "force-dynamic";

export default async function ScopePage({
  searchParams,
}: {
  searchParams?: { client?: string };
}) {
  const [clients, managers] = await Promise.all([getClients(), getManagers()]);
  return (
    <div>
      <PageHeader
        kicker="Scope Master"
        title="Scope & deliverables"
        description="Client-wise monthly deliverables and progress tracking across SEO, GEO, ASO, and GBP."
      />
      <ScopeManager
        clients={clients}
        managers={managers}
        initialClientId={searchParams?.client}
      />
    </div>
  );
}

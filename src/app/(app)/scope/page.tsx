import { getClients, getManagers } from "@/lib/store";
import { buildScopePayload } from "@/lib/scopePayload";
import { PageHeader } from "@/components/PageHeader";
import { ScopeManager } from "@/components/ScopeManager";

export const dynamic = "force-dynamic";

export default async function ScopePage({
  searchParams,
}: {
  searchParams?: { client?: string };
}) {
  const [clients, managers] = await Promise.all([getClients(), getManagers()]);
  const defaultClientId =
    clients.find((c) => c.id === searchParams?.client)?.id ??
    clients.find((c) => c.id === "abcoffee")?.id ??
    clients[0]?.id ??
    "";
  const initialScope = defaultClientId ? await buildScopePayload(defaultClientId, "2026-12") : undefined;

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
        initialScope={initialScope}
      />
    </div>
  );
}

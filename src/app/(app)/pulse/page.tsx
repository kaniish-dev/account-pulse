import { getClients } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { PulseChat } from "@/components/PulseChat";

export const dynamic = "force-dynamic";

export default async function PulsePage() {
  const clients = await getClients();
  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Workspace Assistant"
        title="Pulse"
        description="Ask Pulse anything across clients, monthly scope, 2-week impact, reports, upsell pitches, profitability, and forecasts."
      />
      <PulseChat
        clients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          accountManager: c.accountManager,
        }))}
      />
    </div>
  );
}

import { getClients } from "@/lib/store";
import { getAiConfigStatus } from "@/lib/aiEngine";
import { PulseChat } from "@/components/PulseChat";

export const dynamic = "force-dynamic";

export default async function PulsePage() {
  const clients = await getClients();
  const aiStatus = getAiConfigStatus();
  return (
    <div className="animate-fade-in">
      <PulseChat
        clients={clients.map((c) => ({
          id: c.id,
          name: c.name,
          accountManager: c.accountManager,
        }))}
        initialAiStatus={aiStatus}
      />
    </div>
  );
}

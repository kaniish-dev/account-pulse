import { getClients } from "@/lib/store";
import { PulseChat } from "@/components/PulseChat";

export const dynamic = "force-dynamic";

export default async function PulsePage() {
  const clients = await getClients();
  return (
    <div className="animate-fade-in">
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

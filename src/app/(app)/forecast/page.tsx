import { getClients } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { ForecastView } from "@/components/ForecastView";

export const dynamic = "force-dynamic";

export default async function ForecastPage() {
  const clients = await getClients();
  return (
    <div>
      <PageHeader
        kicker="Challenge 1.3 · Self-correcting forecast"
        title="Forecasting"
        description="Monthly organic clicks, forecast one month ahead. The tool checks every forecast against what happened, reweights its models, and says when its own range can no longer be trusted."
      />
      <ForecastView clients={clients} />
    </div>
  );
}

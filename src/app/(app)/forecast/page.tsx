import { getClients } from "@/lib/store";
import { readOpsState } from "@/lib/opsStore";
import { REDDIT_PERFORMANCE_BY_CLIENT } from "@/lib/data/sepDetails";
import { PageHeader } from "@/components/PageHeader";
import { ForecastView } from "@/components/ForecastView";

export const dynamic = "force-dynamic";

export default async function ForecastPage() {
  const [clients, ops] = await Promise.all([getClients(), readOpsState()]);
  return (
    <div>
      <PageHeader
        kicker="Performance Forecasting"
        title="Forecasting"
        description="Channel-wise SEO, GEO (AI Search), and Reddit performance forecasts across client accounts."
      />
      <ForecastView
        clients={clients}
        wowMomReports={ops.wowMomReports}
        redditByClient={REDDIT_PERFORMANCE_BY_CLIENT}
      />
    </div>
  );
}

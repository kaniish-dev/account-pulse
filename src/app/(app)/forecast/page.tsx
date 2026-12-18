import { getClients } from "@/lib/store";
import { readOpsState } from "@/lib/opsStore";
import { getClientScopeSummaryMap, readScopeStore } from "@/lib/scopeStore";
import { PageHeader } from "@/components/PageHeader";
import { ForecastView } from "@/components/ForecastView";

export const dynamic = "force-dynamic";

export default async function ForecastPage() {
  const [clients, ops, scopeMap, scopeStore] = await Promise.all([
    getClients(),
    readOpsState(),
    getClientScopeSummaryMap("2026-12"),
    readScopeStore(),
  ]);

  return (
    <div>
      <PageHeader
        kicker="Self-Correcting SEO & AI Visibility Forecasting"
        title="Multi-Dimensional Forecasting"
        description="Six independent specialist models — Non-Branded Clicks, DADR Authority, Radar 37 AI Visibility, AI Overviews, LLM Referrals, and Keyword Rankings — backed by validation, drift detection, and self-correction."
      />
      <ForecastView
        clients={clients}
        wowMomReports={ops.wowMomReports}
        radar37ByClient={ops.radar37ByClient}
        authorityByClient={ops.authorityByClient}
        keywordsByClient={ops.keywordsByClient}
        competitorsByClient={ops.competitorsByClient}
        marketEvents={ops.marketEvents}
        forecastRevisions={ops.forecastRevisions}
        implementationByClient={ops.implementationByClient}
        scopeMap={scopeMap}
        brandRegexByClient={ops.brandRegexByClient ?? {}}
        kpiTargetsByClient={ops.kpiTargetsByClient ?? {}}
        scopeItems={scopeStore.items}
        scopeCatalogue={scopeStore.catalogue}
        scopeImplementations={scopeStore.implementations}
      />
    </div>
  );
}

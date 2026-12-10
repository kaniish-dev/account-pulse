import { getManagers } from "@/lib/store";
import { PageHeader } from "@/components/PageHeader";
import { Onboarding } from "@/components/Onboarding";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const managers = await getManagers();
  return (
    <div>
      <PageHeader
        kicker="Onboarding"
        title="Add a client"
        description="Set the monthly scope and add-ons, then bring in the data — upload your centralized KPI sheet or connect GA4 and Search Console. The client then appears in the portfolio with its health, action and forecast."
      />
      <Onboarding managers={managers} />
    </div>
  );
}

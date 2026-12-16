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
        description="Configure client details, monthly scope, add-ons, and live data sources."
      />
      <Onboarding managers={managers} />
    </div>
  );
}

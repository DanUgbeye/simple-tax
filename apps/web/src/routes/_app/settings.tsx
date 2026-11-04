import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/kit";

export const Route = createFileRoute("/_app/settings")({
  component: Page,
});

function Page() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      <EmptyState icon="settings" title="Coming next" body="This section is being rebuilt to match the design." />
    </div>
  );
}

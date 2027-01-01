import { createFileRoute } from "@tanstack/react-router";
import { DateFormatForm } from "@/features/settings/components/date-format-form";

export const Route = createFileRoute("/dashboard/orgs/$orgId/settings/preferences")({
  component: PreferencesPage,
});

function PreferencesPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="font-semibold text-2xl">Preferences</h1>
      <DateFormatForm />
    </div>
  );
}

import { isInstanceAdmin } from "@omnipaper/permissions";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { sessionQueryOptions } from "@/features/auth/queries/session";
import { RegistrationSettingsForm } from "@/features/settings/components/registration-settings-form";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/dashboard/orgs/$orgId/settings/registration")({
  beforeLoad: async ({ params }) => {
    const session = await queryClient.query({ ...sessionQueryOptions, staleTime: "static" });
    const isAdmin = isInstanceAdmin(session?.user?.role);

    if (!isAdmin) {
      throw redirect({ to: "/dashboard/orgs/$orgId/settings", params: { orgId: params.orgId } });
    }
  },
  component: RegistrationPage,
});

function RegistrationPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="font-semibold text-2xl">Registration</h1>
      <RegistrationSettingsForm />
    </div>
  );
}

import { canManageOrg, isInstanceAdmin } from "@omnipaper/permissions";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { sessionQueryOptions } from "@/features/auth/queries/session";
import { ensureOrgRole } from "@/features/organization/queries/organization";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/dashboard/orgs/$orgId/settings/")({
  beforeLoad: async ({ params }) => {
    const role = await ensureOrgRole(params.orgId);

    if (canManageOrg(role)) {
      throw redirect({
        to: "/dashboard/orgs/$orgId/settings/general",
        params: { orgId: params.orgId },
      });
    }

    const session = await queryClient.query({ ...sessionQueryOptions, staleTime: "static" });
    const isAdmin = isInstanceAdmin(session?.user?.role);

    if (isAdmin) {
      throw redirect({
        to: "/dashboard/orgs/$orgId/settings/storage",
        params: { orgId: params.orgId },
      });
    }

    // Everyone has their own preferences, so a plain member lands there.
    throw redirect({
      to: "/dashboard/orgs/$orgId/settings/preferences",
      params: { orgId: params.orgId },
    });
  },
});

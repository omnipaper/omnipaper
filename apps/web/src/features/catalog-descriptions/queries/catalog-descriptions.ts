import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { readApiError } from "@/lib/api-error";

export const catalogDescriptionKeys = {
  proposalCounts: (orgId: string) => ["catalog-descriptions", orgId, "proposal-counts"] as const,
};

// How many AI rewrites wait for a decision, per catalog kind.
export function descriptionProposalCountsQuery({ orgId }: { orgId: string }) {
  return queryOptions({
    queryKey: catalogDescriptionKeys.proposalCounts(orgId),
    queryFn: async () => {
      const res = await api.orgs[":orgId"]["catalog-descriptions"].proposals.counts.$get({
        param: { orgId },
      });
      if (!res.ok) {
        throw new Error("Failed to load description proposals");
      }
      return (await res.json()).counts;
    },
  });
}

export function useResolveDescriptionProposal(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const res = await api.orgs[":orgId"]["catalog-descriptions"].proposals[":id"].$post({
        param: { orgId, id },
        json: { accept },
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to save your decision"));
      }
    },
    onSuccess: (_data, { accept }) => {
      // The entry's own list and the menu counters both change; the proposal does not know which
      // list it belongs to.
      queryClient.invalidateQueries();
      toast.success(accept ? "Description updated" : "Proposal rejected");
    },
    onError: (error) => toast.error(error.message),
  });
}

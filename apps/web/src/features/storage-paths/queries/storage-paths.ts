import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { InferRequestType, InferResponseType } from "hono/client";
import { toast } from "sonner";
import { documentKeys } from "@/features/documents/queries/documents";
import { api } from "@/lib/api";
import { readApiError } from "@/lib/api-error";

export const storagePathKeys = {
  root: ["storage-paths"] as const,
  all: (orgId: string) => [...storagePathKeys.root, orgId] as const,
  lists: (orgId: string) => [...storagePathKeys.all(orgId), "list"] as const,
  descriptions: (orgId: string) => [...storagePathKeys.all(orgId), "description"] as const,
};

export function orgStoragePathsQuery({ orgId }: { orgId: string }) {
  return queryOptions({
    queryKey: storagePathKeys.lists(orgId),
    queryFn: async () => {
      const res = await api.orgs[":orgId"]["storage-paths"].$get({ param: { orgId } });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to load storage paths"));
      }
      return res.json();
    },
  });
}

export type OrgStoragePath = InferResponseType<
  (typeof api.orgs)[":orgId"]["storage-paths"]["$get"],
  200
>["storagePaths"][number];

type UpdateStoragePathBody = InferRequestType<
  (typeof api.orgs)[":orgId"]["storage-paths"][":id"]["$patch"]
>["json"];

export type UpsertStoragePathInput = {
  id?: string;
  path: NonNullable<UpdateStoragePathBody["path"]>;
  description: UpdateStoragePathBody["description"];
  // Who wrote the description in the field; only an update records it.
  descriptionAuthor?: UpdateStoragePathBody["descriptionAuthor"];
};

export function useUpsertStoragePath(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpsertStoragePathInput) => {
      const res = input.id
        ? await api.orgs[":orgId"]["storage-paths"][":id"].$patch({
            param: { orgId, id: input.id },
            json: {
              path: input.path,
              description: input.description,
              descriptionAuthor: input.descriptionAuthor,
            },
          })
        : await api.orgs[":orgId"]["storage-paths"].$post({
            param: { orgId },
            json: { path: input.path, description: input.description ?? undefined },
          });
      if (!res.ok) {
        throw new Error(
          await readApiError(
            res,
            input.id ? "Failed to update storage path" : "Failed to create storage path",
          ),
        );
      }
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: storagePathKeys.lists(orgId) });
      if (input.id) {
        queryClient.invalidateQueries({ queryKey: documentKeys.all(orgId) });
      }
      toast.success(input.id ? "Storage path updated" : "Storage path created");
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useSetStoragePathAiEligible(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, aiEligible }: { id: string; aiEligible: boolean }) => {
      const res = await api.orgs[":orgId"]["storage-paths"][":id"].$patch({
        param: { orgId, id },
        json: { aiEligible },
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to update storage path"));
      }
    },
    onMutate: async ({ id, aiEligible }) => {
      await queryClient.cancelQueries({ queryKey: storagePathKeys.lists(orgId) });
      const previous = queryClient.getQueryData<{ storagePaths: OrgStoragePath[] }>(
        storagePathKeys.lists(orgId),
      );
      queryClient.setQueryData<{ storagePaths: OrgStoragePath[] }>(
        storagePathKeys.lists(orgId),
        (old) =>
          old
            ? {
                ...old,
                storagePaths: old.storagePaths.map((p) => (p.id === id ? { ...p, aiEligible } : p)),
              }
            : old,
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(storagePathKeys.lists(orgId), context.previous);
      }
      toast.error("Failed to update storage path");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: storagePathKeys.lists(orgId) });
    },
  });
}

export function useDeleteStoragePath(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.orgs[":orgId"]["storage-paths"][":id"].$delete({
        param: { orgId, id },
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to delete storage path"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: storagePathKeys.lists(orgId) });
      queryClient.invalidateQueries({ queryKey: documentKeys.all(orgId) });
      toast.success("Storage path deleted");
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useCreateStoragePath(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (path: string) => {
      const res = await api.orgs[":orgId"]["storage-paths"].$post({
        param: { orgId },
        json: { path },
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to create storage path"));
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: storagePathKeys.lists(orgId) });
    },
    onError: (error) => toast.error(error.message),
  });
}

type DescribeStoragePathInput = { id?: string; name: string; description?: string };

export async function describeStoragePath(
  orgId: string,
  input: DescribeStoragePathInput,
): Promise<string> {
  const res = await api.orgs[":orgId"]["storage-paths"].describe.$post({
    param: { orgId },
    json: input,
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, "Failed to write a description"));
  }
  return (await res.json()).description;
}

// An AI-written description for an entry. Cached per name so retyping the same name, or clearing
// the field again, costs nothing.
export function storagePathDescriptionQuery({
  orgId,
  ...input
}: DescribeStoragePathInput & { orgId: string }) {
  return queryOptions({
    queryKey: [...storagePathKeys.descriptions(orgId), input.id ?? null, input.name] as const,
    queryFn: () => describeStoragePath(orgId, input),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

export async function saveStoragePathDescription(
  orgId: string,
  id: string,
  patch: { description: string; descriptionAuthor: "human" | "ai" },
): Promise<void> {
  const res = await api.orgs[":orgId"]["storage-paths"][":id"].$patch({
    param: { orgId, id },
    json: patch,
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, "Failed to save description"));
  }
}

import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type { InferRequestType, InferResponseType } from "hono/client";
import { toast } from "sonner";
import { documentKeys } from "@/features/documents/queries/documents";
import { api } from "@/lib/api";
import { readApiError } from "@/lib/api-error";

export const customPropertyKeys = {
  root: ["custom-properties"] as const,
  all: (orgId: string) => [...customPropertyKeys.root, orgId] as const,
  lists: (orgId: string) => [...customPropertyKeys.all(orgId), "list"] as const,
  descriptions: (orgId: string) => [...customPropertyKeys.all(orgId), "description"] as const,
};

export function orgPropertyDefinitionsQuery({ orgId }: { orgId: string }) {
  return queryOptions({
    queryKey: customPropertyKeys.lists(orgId),
    queryFn: async () => {
      const res = await api.orgs[":orgId"]["custom-properties"].$get({ param: { orgId } });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to load properties"));
      }
      return res.json();
    },
  });
}

// Element type of the org's custom-property definitions, derived from the API response so it stays in
// sync — and `type` is the real enum union, not a loose string.
export type PropertyDefinition = InferResponseType<
  (typeof api.orgs)[":orgId"]["custom-properties"]["$get"],
  200
>["definitions"][number];

type CreatePropertyDefinitionBody = InferRequestType<
  (typeof api.orgs)[":orgId"]["custom-properties"]["$post"]
>["json"];
type UpdatePropertyDefinitionBody = InferRequestType<
  (typeof api.orgs)[":orgId"]["custom-properties"][":id"]["$patch"]
>["json"];

export type UpsertPropertyDefinitionInput = {
  id?: string;
  name: NonNullable<UpdatePropertyDefinitionBody["name"]>;
  type: CreatePropertyDefinitionBody["type"];
  description: UpdatePropertyDefinitionBody["description"];
  // Who wrote the description in the field; only an update records it.
  descriptionAuthor?: UpdatePropertyDefinitionBody["descriptionAuthor"];
  options?: CreatePropertyDefinitionBody["options"];
};

// Create or update a property definition from the manager dialog. A rename only touches the catalog
// query; documents read property names from it, so no need to refetch every document here (delete
// handles that separately).
export function useUpsertPropertyDefinition(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpsertPropertyDefinitionInput) => {
      const res = input.id
        ? await api.orgs[":orgId"]["custom-properties"][":id"].$patch({
            param: { orgId, id: input.id },
            json: {
              name: input.name,
              description: input.description,
              descriptionAuthor: input.descriptionAuthor,
            },
          })
        : await api.orgs[":orgId"]["custom-properties"].$post({
            param: { orgId },
            json: {
              name: input.name,
              type: input.type,
              description: input.description ?? undefined,
              options: input.type === "select" ? input.options : undefined,
            },
          });
      if (!res.ok) {
        throw new Error(
          await readApiError(
            res,
            input.id ? "Failed to update property" : "Failed to create property",
          ),
        );
      }
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: customPropertyKeys.lists(orgId) });
      toast.success(input.id ? "Property updated" : "Property created");
    },
    onError: (error) => toast.error(error.message),
  });
}

// Delete a property definition. Removes the property and its value from every document it was on,
// so refresh the document views too.
export function useDeletePropertyDefinition(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.orgs[":orgId"]["custom-properties"][":id"].$delete({
        param: { orgId, id },
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to delete property"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customPropertyKeys.lists(orgId) });
      queryClient.invalidateQueries({ queryKey: documentKeys.all(orgId) });
      toast.success("Property deleted");
    },
    onError: (error) => toast.error(error.message),
  });
}

// Add a select option to an existing property definition. Only the catalog query changes; the new
// option isn't on any document yet.
export function useAddPropertyOption(orgId: string, definitionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { label: string; color: string }) => {
      const res = await api.orgs[":orgId"]["custom-properties"][":id"].options.$post({
        param: { orgId, id: definitionId },
        json: { label: vars.label, color: vars.color },
      });
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to add option"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customPropertyKeys.lists(orgId) });
    },
    onError: (error) => toast.error(error.message),
  });
}

// Remove a select option from a property definition. The option is removed from any document using
// it, so refresh the document views too.
export function useDeletePropertyOption(orgId: string, definitionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (optionId: string) => {
      const res = await api.orgs[":orgId"]["custom-properties"][":id"].options[":optionId"].$delete(
        {
          param: { orgId, id: definitionId, optionId },
        },
      );
      if (!res.ok) {
        throw new Error(await readApiError(res, "Failed to remove option"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: customPropertyKeys.lists(orgId) });
      queryClient.invalidateQueries({ queryKey: documentKeys.all(orgId) });
    },
    onError: (error) => toast.error(error.message),
  });
}

type DescribePropertyInput = {
  id?: string;
  name: string;
  description?: string;
  type: PropertyDefinition["type"];
};

export async function describeProperty(
  orgId: string,
  input: DescribePropertyInput,
): Promise<string> {
  const res = await api.orgs[":orgId"]["custom-properties"].describe.$post({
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
export function propertyDescriptionQuery({
  orgId,
  ...input
}: DescribePropertyInput & { orgId: string }) {
  return queryOptions({
    queryKey: [
      ...customPropertyKeys.descriptions(orgId),
      input.id ?? null,
      input.name,
      input.type,
    ] as const,
    queryFn: () => describeProperty(orgId, input),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

export async function savePropertyDescription(
  orgId: string,
  id: string,
  patch: { description: string; descriptionAuthor: "human" | "ai" },
): Promise<void> {
  const res = await api.orgs[":orgId"]["custom-properties"][":id"].$patch({
    param: { orgId, id },
    json: patch,
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, "Failed to save description"));
  }
}

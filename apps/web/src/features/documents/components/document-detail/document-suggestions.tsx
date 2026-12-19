import { useQuery } from "@tanstack/react-query";
import { orgPropertyDefinitionsQuery } from "@/features/custom-properties/queries/custom-properties";
import { orgDocumentTypesQuery } from "@/features/document-types/queries/document-types";
import type { DocumentTag } from "@/features/documents/queries/documents";
import { documentSuggestionsQuery } from "@/features/documents/queries/suggestions";
import { orgStoragePathsQuery } from "@/features/storage-paths/queries/storage-paths";
import { orgTagsQuery } from "@/features/tags/queries/tags";
import { InlineSuggestion } from "../inline-suggestion";
import { suggestedTags, TagSuggestions } from "../tag-suggestions";

export function useDocumentSuggestions({
  orgId,
  documentId,
  tags,
}: {
  orgId: string;
  documentId: string;
  tags: DocumentTag[];
}) {
  const { data } = useQuery(documentSuggestionsQuery({ orgId, documentId }));
  const { data: types } = useQuery(orgDocumentTypesQuery({ orgId }));
  const { data: paths } = useQuery(orgStoragePathsQuery({ orgId }));
  const { data: properties } = useQuery(orgPropertyDefinitionsQuery({ orgId }));
  const { data: taxonomy } = useQuery(orgTagsQuery({ orgId }));

  const rows = new Map<string, React.ReactNode>();
  for (const suggestion of data?.suggestions ?? []) {
    const { field, suggestedValue: value, id } = suggestion;
    if (field === "tags") {
      const options = suggestedTags(suggestion, tags, taxonomy?.tags ?? []);
      if (options.length)
        rows.set(
          "tags",
          <TagSuggestions
            key={id}
            orgId={orgId}
            documentId={documentId}
            tags={tags}
            options={options}
            suggestion={suggestion}
          />,
        );
      continue;
    }

    const definition = properties?.definitions.find(
      (p) => p.id === suggestion.customPropertyDefinitionId,
    );
    const fieldLabel = {
      title: "Title",
      documentDate: "Date",
      documentType: "Type",
      storagePath: "Folder",
      customProperty: definition?.name,
    }[field];
    let label: string | undefined;
    if ("value" in value) label = value.value;
    else if ("newOptionLabel" in value) label = value.newOptionLabel;
    else if ("selectOptionId" in value)
      label = definition?.options.find((o) => o.id === value.selectOptionId)?.label;
    else if ("id" in value) {
      label =
        field === "storagePath"
          ? paths?.storagePaths.find((p) => p.id === value.id)?.path
          : types?.documentTypes.find((t) => t.id === value.id)?.name;
    }

    if (!fieldLabel || !label) continue;
    rows.set(
      definition ? `property-${definition.id}` : field,
      <InlineSuggestion
        key={id}
        orgId={orgId}
        documentId={documentId}
        suggestionId={id}
        label={label}
        fieldLabel={fieldLabel}
        isNew={"newOptionLabel" in value || (field === "storagePath" && "value" in value)}
      />,
    );
  }
  return rows;
}

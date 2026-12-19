import { PlusIcon, XIcon, CheckCheckIcon } from "lucide-react";
import { type DocumentTag, useSetDocumentTags } from "@/features/documents/queries/documents";
import {
  type DocumentSuggestion,
  useAcceptSuggestion,
  useDismissSuggestion,
} from "@/features/documents/queries/suggestions";
import { TagChip } from "@/features/tags/components/tag-chip";
import { type OrgTag, useCreateTag } from "@/features/tags/queries/tags";

export function suggestedTags(
  suggestion: DocumentSuggestion,
  tags: DocumentTag[],
  orgTags: OrgTag[],
) {
  const value = suggestion.suggestedValue;
  if (!("existingIds" in value)) {
    return [];
  }

  const attachedIds = new Set(tags.map((t) => t.id));
  const attachedNames = new Set(tags.map((t) => t.name.toLowerCase()));

  // Only surface what isn't on the document yet, so taking a tag makes it disappear from the list.
  const existing = value.existingIds
    .map((id) => orgTags.find((t) => t.id === id))
    .filter((t): t is OrgTag => t !== undefined && !attachedIds.has(t.id));
  const newNames = value.newNames.filter((n) => !attachedNames.has(n.toLowerCase()));

  return [
    ...existing.map((tag) => ({ name: tag.name, tag })),
    ...newNames.map((name) => ({ name, tag: null })),
  ];
}
export function TagSuggestions({
  orgId,
  documentId,
  suggestion,
  options,
  tags,
}: {
  orgId: string;
  documentId: string;
  suggestion: DocumentSuggestion;
  tags: DocumentTag[];
  options: ReturnType<typeof suggestedTags>;
}) {
  const setTags = useSetDocumentTags(orgId, documentId);
  const createTag = useCreateTag(orgId);
  const accept = useAcceptSuggestion(orgId, documentId);
  const dismiss = useDismissSuggestion(orgId, documentId);

  const remaining = options.length;
  // The server retires the suggestion on edit. Only an explicit dismissal sends a dismiss request.
  const addTag = (tag: DocumentTag) => {
    setTags.mutate([...tags, { id: tag.id, name: tag.name, color: tag.color }]);
  };

  const pending = setTags.isPending || createTag.isPending || accept.isPending || dismiss.isPending;
  return (
    <>
      {options.map(({ name, tag }) => (
        <button
          key={tag?.id ?? `new-${name}`}
          type="button"
          disabled={pending}
          aria-label={tag ? `Add ${name}` : `Create and add ${name}`}
          onClick={() => {
            if (tag) addTag(tag);
            else createTag.mutate(name, { onSuccess: ({ tag }) => addTag(tag) });
          }}
          title={tag ? `Add ${name}` : `Create and add ${name}`}
          className="inline-flex max-w-full items-center gap-1 rounded-md text-xs text-muted-foreground hover:text-primary disabled:opacity-50"
        >
          <PlusIcon aria-hidden="true" className="size-3 shrink-0" />
          {tag ? (
            <TagChip name={name} color={tag.color} className="shrink" />
          ) : (
            <span className="truncate underline decoration-dotted underline-offset-4">{name}</span>
          )}
        </button>
      ))}
      <span className="inline-flex text-muted-foreground">
        {remaining > 1 && (
          <button
            type="button"
            className="grid size-6 place-items-center hover:text-primary"
            disabled={pending}
            title="Add all suggested tags"
            aria-label="Add all suggested tags"
            onClick={() => accept.mutate(suggestion.id)}
          >
            <CheckCheckIcon className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          className="grid size-6 place-items-center hover:text-foreground"
          disabled={pending}
          title="Dismiss suggested tags"
          aria-label="Dismiss suggested tags"
          onClick={() => dismiss.mutate(suggestion.id)}
        >
          <XIcon className="size-3.5" />
        </button>
      </span>
    </>
  );
}

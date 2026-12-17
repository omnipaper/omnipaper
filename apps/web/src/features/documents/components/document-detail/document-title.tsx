import { useQuery } from "@tanstack/react-query";
import { PencilIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { InlineSuggestion } from "@/features/documents/components/inline-suggestion";
import { useUpdateDocumentMetadata } from "@/features/documents/queries/documents";
import { documentSuggestionsQuery } from "@/features/documents/queries/suggestions";

export function DocumentTitle({
  orgId,
  documentId,
  title,
}: {
  orgId: string;
  documentId: string;
  title: string;
}) {
  const [editing, setEditing] = useState(false);
  const patch = useUpdateDocumentMetadata(orgId, documentId);
  const { data } = useQuery(documentSuggestionsQuery({ orgId, documentId }));
  const suggestion = data?.suggestions.find((s) => s.field === "title");
  return (
    <>
      {editing ? (
        <textarea
          autoFocus
          aria-label="Title"
          defaultValue={title}
          maxLength={255}
          rows={2}
          className="block max-h-32 w-full resize-none rounded-md bg-muted/50 text-base leading-6 font-semibold outline-2 outline-offset-4 outline-primary/60 [field-sizing:content]"
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" || e.key === "Enter") {
              e.preventDefault();
              if (e.key === "Escape") e.currentTarget.value = title;
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            const value = e.currentTarget.value.replace(/[\r\n]+/g, " ").trim();
            setEditing(false);
            if (value && value !== title)
              patch.mutate({ body: { title: value }, optimistic: { title: value } });
          }}
        />
      ) : (
        <h1 className="w-full min-w-0">
          <button
            type="button"
            className="group/title flex w-full items-start gap-2 rounded-sm text-left text-base leading-6 font-semibold tracking-tight"
            title={title}
            aria-label={`Rename document, ${title}`}
            onClick={() => setEditing(true)}
          >
            <span className="line-clamp-3 flex-1 [overflow-wrap:anywhere]">
              {title.split(/(?<=_)/).map((part, i) => (
                <Fragment key={i}>
                  {i > 0 && <wbr />}
                  {part}
                </Fragment>
              ))}
            </span>
            <PencilIcon className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover/title:text-primary" />
          </button>
        </h1>
      )}
      {suggestion && "value" in suggestion.suggestedValue && (
        <InlineSuggestion
          orgId={orgId}
          documentId={documentId}
          suggestionId={suggestion.id}
          label={suggestion.suggestedValue.value}
          fieldLabel="Title"
          current={title}
        />
      )}
    </>
  );
}

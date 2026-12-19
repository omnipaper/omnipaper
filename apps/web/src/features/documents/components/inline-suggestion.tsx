import { XIcon } from "lucide-react";
import {
  useAcceptSuggestion,
  useDismissSuggestion,
} from "@/features/documents/queries/suggestions";

export function InlineSuggestion({
  orgId,
  documentId,
  suggestionId,
  label,
  fieldLabel,
  isNew,
}: {
  orgId: string;
  documentId: string;
  suggestionId: string;
  label: string;
  fieldLabel: string;
  // The value would be created on apply (allowNew), not picked from existing ones.
  isNew?: boolean;
}) {
  const accept = useAcceptSuggestion(orgId, documentId);
  const dismiss = useDismissSuggestion(orgId, documentId);

  const pending = accept.isPending || dismiss.isPending;
  const apply = `${isNew ? "Create and use" : "Apply"} ${label} for ${fieldLabel}`;
  const reject = `Dismiss suggestion for ${fieldLabel}`;
  return (
    <div className="col-start-2 flex min-w-0 items-center gap-1 pl-2 text-[13px]">
      <button
        type="button"
        title={apply}
        aria-label={apply}
        disabled={pending}
        onClick={() => accept.mutate(suggestionId)}
        className="min-w-0 py-1 text-left text-primary underline decoration-dotted underline-offset-4 hover:decoration-solid disabled:opacity-50 [overflow-wrap:anywhere]"
      >
        {label}
        {isNew && <span className="ml-1 text-xs">(new)</span>}
      </button>
      <button
        type="button"
        title={reject}
        aria-label={reject}
        disabled={pending}
        onClick={() => dismiss.mutate(suggestionId)}
        className="grid size-6 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
}

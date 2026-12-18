import { Textarea } from "@omnipaper/ui/components/textarea";
import { Loader2Icon, SparklesIcon } from "lucide-react";

// How long the name must rest before a suggestion is requested, and the shortest name worth one.
export const DESCRIPTION_SUGGESTION_DELAY_MS = 600;
export const DESCRIPTION_SUGGESTION_MIN_NAME = 2;

// A description field with an AI suggestion shown as ghost text while the field is empty. Tab (or
// the hint under the field) takes it; typing hides it; clearing the field brings it back. It
// never replaces what the user wrote.
export function AiDescriptionField({
  id,
  value,
  onChange,
  suggestion,
  isSuggesting,
  placeholder,
  maxLength = 500,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  suggestion: string | undefined;
  isSuggesting: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const ghost = value === "" && suggestion ? suggestion : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && ghost) {
            e.preventDefault();
            onChange(ghost);
          }
        }}
        placeholder={ghost ?? placeholder}
        maxLength={maxLength}
        rows={3}
        className="resize-none"
      />
      <div className="flex min-h-4 items-center text-muted-foreground text-xs">
        {ghost ? (
          <button
            type="button"
            onClick={() => onChange(ghost)}
            className="inline-flex items-center gap-1 rounded hover:text-foreground"
          >
            <SparklesIcon className="size-3" aria-hidden="true" />
            AI suggestion. Press
            <kbd className="rounded border px-1 font-sans text-[10px]">Tab</kbd>
            to use it.
          </button>
        ) : isSuggesting && value === "" ? (
          <span className="inline-flex items-center gap-1">
            <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
            Writing a suggestion…
          </span>
        ) : null}
      </div>
    </div>
  );
}

import { Button } from "@omnipaper/ui/components/button";
import { Textarea } from "@omnipaper/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { Loader2Icon, SparklesIcon, XIcon } from "lucide-react";

// How long the name must rest before a suggestion is requested, and the shortest name worth one.
export const DESCRIPTION_SUGGESTION_DELAY_MS = 600;
export const DESCRIPTION_SUGGESTION_MIN_NAME = 2;

export type DescriptionAuthor = "human" | "ai";
export type DescriptionPatch = { description: string; descriptionAuthor: DescriptionAuthor };

// A description field with two kinds of AI help. While the field is empty, a suggestion shows as
// ghost text: Tab (or the hint under the field) takes it. Once it has text, "Rewrite with AI"
// asks for a new version and shows it under the field until the user takes or drops it. Neither
// replaces what the user wrote on its own. onChange reports who wrote the value now in the field.
export function AiDescriptionField({
  id,
  value,
  onChange,
  suggestion,
  isSuggesting,
  rewrite,
  placeholder,
  maxLength = 500,
}: {
  id: string;
  value: string;
  onChange: (value: string, author: DescriptionAuthor) => void;
  suggestion: string | undefined;
  isSuggesting: boolean;
  // Writes a new version from the current text and the entry's documents. Omit to hide the button.
  rewrite?: (current: string) => Promise<string>;
  placeholder?: string;
  maxLength?: number;
}) {
  const ghost = value === "" && suggestion ? suggestion : undefined;
  const rewritten = useMutation({
    mutationFn: async (current: string) => {
      if (!rewrite) {
        throw new Error("Rewriting is not available here");
      }
      return rewrite(current);
    },
  });
  const proposal = rewritten.data;

  return (
    <div className="flex flex-col gap-1.5">
      <Textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value, "human")}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && ghost) {
            e.preventDefault();
            onChange(ghost, "ai");
          }
        }}
        placeholder={ghost ?? placeholder}
        maxLength={maxLength}
        rows={3}
        className="resize-none"
      />
      <div className="flex min-h-4 items-center justify-between gap-2 text-muted-foreground text-xs">
        {ghost ? (
          <button
            type="button"
            onClick={() => onChange(ghost, "ai")}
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
        ) : rewritten.error ? (
          <span className="text-destructive">
            The AI could not rewrite it: {rewritten.error.message}
          </span>
        ) : (
          <span />
        )}
        {rewrite && value.trim() !== "" ? (
          <button
            type="button"
            disabled={rewritten.isPending}
            onClick={() => rewritten.mutate(value.trim())}
            className="inline-flex shrink-0 items-center gap-1 rounded hover:text-foreground disabled:opacity-50"
          >
            {rewritten.isPending ? (
              <Loader2Icon className="size-3 animate-spin" aria-hidden="true" />
            ) : (
              <SparklesIcon className="size-3" aria-hidden="true" />
            )}
            {rewritten.isPending ? "Rewriting…" : "Rewrite with AI"}
          </button>
        ) : null}
      </div>
      {proposal && proposal !== value.trim() ? (
        <div className="flex flex-col gap-2 rounded-md border border-dashed p-2.5 text-sm">
          <span className="flex items-start gap-1.5">
            <SparklesIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>{proposal}</span>
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onChange(proposal, "ai");
                rewritten.reset();
              }}
            >
              Use it
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Dismiss rewrite"
              onClick={() => rewritten.reset()}
            >
              <XIcon />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

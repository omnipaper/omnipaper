import { Button } from "@omnipaper/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@omnipaper/ui/components/dialog";
import { Textarea } from "@omnipaper/ui/components/textarea";
import { useMutation, useQueries } from "@tanstack/react-query";
import { Loader2Icon, SparklesIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { DescriptionPatch } from "@/components/settings/refresh-description-dialog";

// One run handles this many entries, so a large catalog does not fire dozens of model calls at
// once. The button stays for the rest.
const BATCH_SIZE = 20;

export type DescribableItem = { id: string; label: string };

type DescribeMissingProps = {
  // Plural noun for the entries, e.g. "tags".
  noun: string;
  items: DescribableItem[];
  describe: (item: DescribableItem) => Promise<string>;
  // Cache key for an entry's suggestion, shared with the form so neither asks twice.
  descriptionKey: (item: DescribableItem) => readonly unknown[];
  save: (item: DescribableItem, patch: DescriptionPatch) => Promise<void>;
  onSaved: () => void;
};

// Writes AI descriptions for catalog entries that have none and lets the user review, edit or drop
// each one before anything is saved. Renders nothing when every entry is described.
export function DescribeMissingButton(props: DescribeMissingProps) {
  const [open, setOpen] = useState(false);

  if (props.items.length === 0) {
    return null;
  }

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <SparklesIcon />
        Describe missing ({props.items.length})
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          {open ? <DescribeMissingBody {...props} onDone={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DescribeMissingBody({
  noun,
  items,
  describe,
  descriptionKey,
  save,
  onSaved,
  onDone,
}: DescribeMissingProps & { onDone: () => void }) {
  // Frozen at open: saving refreshes the list, which must not reshuffle the rows under review.
  const [batch] = useState(() => items.slice(0, BATCH_SIZE));
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [dropped, setDropped] = useState<string[]>([]);

  const results = useQueries({
    queries: batch.map((item) => ({
      queryKey: descriptionKey(item),
      queryFn: () => describe(item),
      staleTime: Number.POSITIVE_INFINITY,
      retry: false,
    })),
  });

  const rows = batch
    .map((item, index) => {
      const result = results[index];
      return {
        item,
        text: edits[item.id] ?? result?.data ?? "",
        isEdited: edits[item.id] !== undefined && edits[item.id] !== result?.data,
        isWriting: result?.isPending ?? true,
        error: result?.error?.message,
      };
    })
    .filter((row) => !dropped.includes(row.item.id));
  const ready = rows.filter((row) => row.text.trim() !== "");
  const isWriting = rows.some((row) => row.isWriting);

  const saveAll = useMutation({
    mutationFn: async () => {
      for (const row of ready) {
        await save(row.item, {
          description: row.text.trim(),
          descriptionAuthor: row.isEdited ? "human" : "ai",
        });
      }
      return ready.length;
    },
    onSuccess: (count) => {
      toast.success(`Saved ${count} ${count === 1 ? "description" : "descriptions"}`);
      onSaved();
      onDone();
    },
    onError: (error) => {
      toast.error(error.message);
      onSaved();
    },
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Describe {noun} with AI</DialogTitle>
        <DialogDescription>
          Review each description. Edit it, or remove the row to skip it. Nothing is saved until you
          confirm.
          {items.length > batch.length
            ? ` Showing ${batch.length} of ${items.length}; run this again for the rest.`
            : ""}
        </DialogDescription>
      </DialogHeader>
      <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pr-1">
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing left to save.</p>
        ) : (
          rows.map((row) => (
            <div key={row.item.id} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`describe-${row.item.id}`} className="truncate font-medium text-sm">
                  {row.item.label}
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0 text-muted-foreground"
                  aria-label={`Skip ${row.item.label}`}
                  onClick={() => setDropped((prev) => [...prev, row.item.id])}
                >
                  <XIcon />
                </Button>
              </div>
              <Textarea
                id={`describe-${row.item.id}`}
                value={row.text}
                onChange={(e) => setEdits((prev) => ({ ...prev, [row.item.id]: e.target.value }))}
                placeholder={row.isWriting ? "Writing…" : (row.error ?? "No description")}
                maxLength={500}
                rows={2}
                className="resize-none"
              />
            </div>
          ))
        )}
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          disabled={ready.length === 0 || isWriting || saveAll.isPending}
          onClick={() => saveAll.mutate()}
        >
          {isWriting || saveAll.isPending ? <Loader2Icon className="animate-spin" /> : null}
          {saveAll.isPending
            ? "Saving…"
            : isWriting
              ? "Writing…"
              : `Save ${ready.length} ${ready.length === 1 ? "description" : "descriptions"}`}
        </Button>
      </DialogFooter>
    </>
  );
}

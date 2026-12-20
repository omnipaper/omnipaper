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
import { Label } from "@omnipaper/ui/components/label";
import { Textarea } from "@omnipaper/ui/components/textarea";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export type DescriptionPatch = { description: string; descriptionAuthor: "human" | "ai" };

export type RefreshDescription = {
  // The entry's name, shown in the title.
  label: string;
  current: string | null;
  describe: () => Promise<string>;
  save: (patch: DescriptionPatch) => Promise<void>;
  onSaved: () => void;
};

type RefreshDescriptionDialogProps = RefreshDescription & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Has the AI write an entry's description again and shows it next to the current one. Nothing is
// saved until the user confirms.
export function RefreshDescriptionDialog({
  open,
  onOpenChange,
  ...refresh
}: RefreshDescriptionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        {open ? <RefreshDescriptionBody {...refresh} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RefreshDescriptionBody({
  label,
  current,
  describe,
  save,
  onSaved,
  onDone,
}: RefreshDescription & { onDone: () => void }) {
  const [edited, setEdited] = useState<string | null>(null);
  const written = useQuery({
    queryKey: ["refresh-description", label],
    queryFn: describe,
    // A refresh must reflect the documents as they are now, never an earlier answer.
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const text = edited ?? written.data ?? "";

  const saveDescription = useMutation({
    mutationFn: () =>
      save({
        description: text.trim(),
        descriptionAuthor: edited === null || edited === written.data ? "ai" : "human",
      }),
    onSuccess: () => {
      toast.success("Description saved");
      onSaved();
      onDone();
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Refresh description: {label}</DialogTitle>
        <DialogDescription>
          The AI writes a new description from the documents this entry has now. Edit it if needed.
          Nothing changes until you save.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="font-medium text-sm">Current</span>
          <p className="text-muted-foreground text-sm">{current || "No description"}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="refreshed-description">New</Label>
          <Textarea
            id="refreshed-description"
            value={text}
            onChange={(e) => setEdited(e.target.value)}
            placeholder={written.isPending ? "Writing…" : "Write a description"}
            disabled={written.isPending}
            maxLength={500}
            rows={3}
            className="resize-none"
          />
          {written.error ? (
            <p className="text-destructive text-sm">
              The AI could not write a description: {written.error.message}
            </p>
          ) : null}
        </div>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          disabled={text.trim() === "" || written.isPending || saveDescription.isPending}
          onClick={() => saveDescription.mutate()}
        >
          {written.isPending || saveDescription.isPending ? (
            <Loader2Icon className="animate-spin" />
          ) : null}
          {written.isPending ? "Writing…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  );
}

import { Button } from "@omnipaper/ui/components/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@omnipaper/ui/components/dialog";
import { Link } from "@tanstack/react-router";
import { ArrowUpRightIcon, ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import type { DocumentRow } from "@/features/documents/queries/documents";
import { formatInstantDate } from "@/lib/format";
import { DocumentThumbnail } from "./document-thumbnail";

export function QuickPreview({
  orgId,
  documents,
  selected,
  onSelect,
}: {
  orgId: string;
  documents: DocumentRow[];
  selected?: string;
  onSelect: (id?: string) => void;
}) {
  const index = selected ? documents.findIndex((doc) => doc.id === selected) : -1;
  const current = documents[index];
  function step(delta: number) {
    const next = documents[index + delta];
    if (next) onSelect(next.id);
  }
  return (
    <Dialog
      open={Boolean(current)}
      onOpenChange={(open) => {
        if (!open) onSelect(undefined);
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="viewer"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") step(-1);
          if (event.key === "ArrowRight") step(1);
        }}
      >
        {current && (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <DialogClose asChild>
                <Button variant="ghost" size="icon" aria-label="Close preview">
                  <XIcon />
                </Button>
              </DialogClose>
              <DialogTitle className="min-w-0 flex-1 truncate text-sm font-medium">
                {current.title}
              </DialogTitle>
              <Button asChild size="sm">
                <Link to="/dashboard/orgs/$orgId/documents/$id" params={{ orgId, id: current.id }}>
                  Open <ArrowUpRightIcon />
                </Link>
              </Button>
            </div>
            <div className="relative flex min-h-0 items-center justify-center">
              <DocumentThumbnail layout="preview" orgId={orgId} doc={current} />
            </div>
            <div className="flex items-center justify-center gap-5">
              <Button
                variant="ghost"
                size="icon"
                disabled={index <= 0}
                onClick={() => step(-1)}
                aria-label="Previous document"
              >
                <ChevronLeftIcon />
              </Button>
              <span aria-live="polite" className="text-sm tabular-nums">
                {formatInstantDate(current.createdAt)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                disabled={index === documents.length - 1}
                onClick={() => step(1)}
                aria-label="Next document"
              >
                <ChevronRightIcon />
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

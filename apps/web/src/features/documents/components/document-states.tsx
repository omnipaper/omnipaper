import { Button } from "@omnipaper/ui/components/button";
import { FileWarningIcon, RefreshCwIcon } from "lucide-react";
import type { DocumentView } from "../filters/types";

export function DocumentsLoading({ view }: { view: DocumentView }) {
  return (
    <div role="status" className="motion-safe:animate-pulse">
      <span className="sr-only">Loading documents</span>
      <div aria-hidden className={view === "gallery" ? "archive-grid" : "divide-y"}>
        {Array.from({ length: 8 }, (_, i) =>
          view === "gallery" ? (
            <div key={i} className="overflow-hidden rounded-xl border">
              <div className="aspect-[1.55] bg-muted" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-3/4 rounded bg-muted" />
                <div className="h-2 w-1/3 rounded bg-muted" />
              </div>
            </div>
          ) : (
            <div key={i} className="flex items-center gap-4 py-4">
              <div className="size-5 rounded bg-muted" />
              <div className="h-3 w-1/3 rounded bg-muted" />
              <div className="ml-auto h-3 w-1/5 rounded bg-muted" />
            </div>
          ),
        )}
      </div>
    </div>
  );
}

export function DocumentError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center text-sm"
    >
      <FileWarningIcon className="size-7 text-muted-foreground" strokeWidth={1.5} />
      <p className="font-medium">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCwIcon />
          Try again
        </Button>
      )}
    </div>
  );
}

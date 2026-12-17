import { Loader2Icon } from "lucide-react";

export function PageLoader() {
  return (
    <div
      role="status"
      className="flex min-h-[40vh] w-full flex-1 flex-col items-center justify-center gap-3"
    >
      <Loader2Icon className="size-5 motion-safe:animate-spin text-primary" />
      <span className="sr-only">Loading...</span>
    </div>
  );
}

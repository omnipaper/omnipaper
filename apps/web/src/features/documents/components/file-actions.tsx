import { Button } from "@omnipaper/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@omnipaper/ui/components/dropdown-menu";
import { Link } from "@tanstack/react-router";
import { EllipsisIcon, EyeIcon, LinkIcon, ArrowUpRightIcon, DownloadIcon } from "lucide-react";
import { toast } from "sonner";
import type { DocumentRow } from "@/features/documents/queries/documents";
import { api } from "@/lib/api";
import { readApiError } from "@/lib/api-error";

export async function downloadDocument({ orgId, id }: { orgId: string; id: string }) {
  try {
    const res = await api.orgs[":orgId"].documents[":id"].download.$get({ param: { orgId, id } });
    if (!res.ok) {
      toast.error(await readApiError(res, "Download failed"));
      return;
    }
    const { downloadUrl } = await res.json();
    window.open(downloadUrl, "_blank", "noopener");
  } catch {
    toast.error("Download failed");
  }
}

export function FileActions({
  orgId,
  doc,
  onPreview,
  className,
}: {
  orgId: string;
  doc: DocumentRow;
  onPreview: (id: string) => void;
  className?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          className={className}
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for ${doc.title}`}
        >
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onPreview(doc.id)}>
          <EyeIcon />
          Quick preview
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => downloadDocument({ orgId, id: doc.id })}>
          <DownloadIcon />
          Download
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/dashboard/orgs/$orgId/documents/$id" params={{ orgId, id: doc.id }}>
            <ArrowUpRightIcon />
            Open document
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={async () => {
            try {
              await navigator.clipboard.writeText(
                new URL(
                  `/dashboard/orgs/${encodeURIComponent(orgId)}/documents/${encodeURIComponent(doc.id)}`,
                  window.location.origin,
                ).href,
              );
              toast.success("Link copied");
            } catch {
              toast.error("Could not copy link");
            }
          }}
        >
          <LinkIcon />
          Copy link
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

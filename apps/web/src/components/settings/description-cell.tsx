import { Button } from "@omnipaper/ui/components/button";
import { SparklesIcon } from "lucide-react";
import { useResolveDescriptionProposal } from "@/features/catalog-descriptions/queries/catalog-descriptions";
import { EMPTY_LABEL, formatRelativeDay } from "@/lib/format";

type DescriptionAuthor = {
  author: "human" | "ai";
  name: string | null;
  writtenAt: string;
};

type DescriptionCellProps = {
  orgId: string;
  description: string | null;
  // Null for a description saved before authorship was recorded.
  author: DescriptionAuthor | null;
  // A rewrite the AI suggests for a description a person wrote or approved.
  proposal: { id: string; text: string | null } | null;
};

// A catalog entry's description with who wrote it and when underneath, and the AI's proposed
// rewrite when one is waiting.
export function DescriptionCell({ orgId, description, author, proposal }: DescriptionCellProps) {
  const resolve = useResolveDescriptionProposal(orgId);

  if (!description) {
    return <span>{EMPTY_LABEL}</span>;
  }

  return (
    <div className="flex flex-col gap-0.5">
      <span className="line-clamp-1">{description}</span>
      {author ? (
        <span className="flex items-center gap-1 text-muted-foreground/70 text-xs">
          {author.author === "ai" ? <SparklesIcon className="size-3" /> : null}
          {author.author === "human" ? (author.name ?? "Someone") : "AI"}
          {author.author === "ai" && author.name ? ` · approved by ${author.name}` : ""} ·{" "}
          {formatRelativeDay(author.writtenAt)}
        </span>
      ) : null}
      {proposal?.text ? (
        <div className="mt-1.5 flex flex-col gap-1.5 rounded-md border border-dashed p-2">
          <span className="flex items-start gap-1.5 text-foreground text-sm">
            <SparklesIcon className="mt-0.5 size-3.5 shrink-0" />
            <span>
              <span className="text-muted-foreground">Proposed: </span>
              {proposal.text}
            </span>
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={resolve.isPending}
              onClick={() => resolve.mutate({ id: proposal.id, accept: true })}
            >
              Accept
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={resolve.isPending}
              onClick={() => resolve.mutate({ id: proposal.id, accept: false })}
            >
              Reject
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

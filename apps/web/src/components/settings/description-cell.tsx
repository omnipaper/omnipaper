import { SparklesIcon } from "lucide-react";
import { EMPTY_LABEL, formatRelativeDay } from "@/lib/format";

type DescriptionAuthor = {
  author: "human" | "ai";
  name: string | null;
  writtenAt: string;
};

type DescriptionCellProps = {
  description: string | null;
  // Null for a description saved before authorship was recorded.
  author: DescriptionAuthor | null;
};

// A catalog entry's description with who wrote it and when underneath.
export function DescriptionCell({ description, author }: DescriptionCellProps) {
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
    </div>
  );
}

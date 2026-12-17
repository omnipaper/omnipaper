import { Badge } from "@omnipaper/ui/components/badge";
import { cn } from "@omnipaper/ui/lib/utils";
import { X } from "lucide-react";

type TagChipProps = {
  name: string;
  color: string;
  // When provided, renders a remove button. Omit for a read-only chip (e.g. in the document list).
  onRemove?: () => void;
  disabled?: boolean;
  className?: string;
};

export function TagChip({ name, color, onRemove, disabled, className }: TagChipProps) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "h-auto max-w-full min-w-0 gap-1.5 rounded-md border-transparent px-1.5 py-0.5 text-xs font-normal text-foreground",
        className,
      )}
      style={
        onRemove
          ? undefined
          : { backgroundColor: `color-mix(in srgb, ${color} 12%, var(--background))` }
      }
    >
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <span
        title={name}
        className={onRemove ? "min-w-0 whitespace-normal [overflow-wrap:anywhere]" : "truncate"}
      >
        {name}
      </span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Remove ${name}`}
          className="-mr-0.5 shrink-0 rounded-full p-0.5 opacity-70 hover:bg-black/15 hover:opacity-100 disabled:pointer-events-none disabled:opacity-50"
        >
          <X className="size-3" />
        </button>
      ) : null}
    </Badge>
  );
}

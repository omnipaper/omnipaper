import { cn } from "@omnipaper/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { CalendarIcon, CalendarPlusIcon, FolderIcon, ShapesIcon, TagIcon } from "lucide-react";
import { useState } from "react";
import {
  DocumentThumbnail,
  fileTypeIcon,
} from "@/features/documents/components/document-thumbnail";
import { useDisplayProperties } from "@/features/documents/filters/display-properties";
import type { DocumentRow } from "@/features/documents/queries/documents";
import { SelectCheckbox } from "@/features/documents/selection/select-checkbox";
import { TagChip } from "@/features/tags/components/tag-chip";
import {
  EMPTY_LABEL,
  fileTypeLabel,
  formatCalendarDate,
  formatInstantDate,
  formatRelativeDay,
} from "@/lib/format";
import { FileActions } from "./file-actions";
import { QuickPreview } from "./quick-preview";

type DocumentCardsProps = {
  orgId: string;
  documents: DocumentRow[];
  home?: boolean;
  selection?: {
    isSelected: (id: string) => boolean;
    onToggle: (id: string, shiftKey: boolean) => void;
  };
};

// Library thumbnails follow the same display settings as the table.
export function DocumentCards({ orgId, documents, selection, home = false }: DocumentCardsProps) {
  const { isOn } = useDisplayProperties();
  const [preview, setPreview] = useState<string>();
  const show = home ? (key: string) => key === "tags" || key === "created" : isOn;

  function card(doc: DocumentRow) {
    const Icon = fileTypeIcon(doc.mimeType);
    const selected = selection?.isSelected(doc.id);
    const fileType = show("fileType") ? fileTypeLabel(doc.mimeType) : null;
    const typeName = show("documentType") ? doc.documentTypeName || EMPTY_LABEL : null;
    const showTags = show("tags") && doc.tags.length > 0;
    const docDate = show("date")
      ? doc.documentDate
        ? formatCalendarDate(doc.documentDate)
        : EMPTY_LABEL
      : null;
    const added = show("created") ? formatRelativeDay(doc.createdAt) : null;
    const pathName = show("path") ? doc.storagePathName || EMPTY_LABEL : null;

    return (
      <li key={doc.id} className="file-card group" data-selected={selected}>
        {selection && (
          <div
            className={cn(
              "absolute left-2 top-2 z-10 rounded-md bg-background p-1 shadow-sm transition-opacity",
              !selected &&
                "pointer-fine:opacity-0 pointer-fine:group-focus-within:opacity-100 pointer-fine:group-hover:opacity-100",
            )}
          >
            <SelectCheckbox
              checked={Boolean(selected)}
              onToggle={(shiftKey) => selection.onToggle(doc.id, shiftKey)}
              label={`Select ${doc.title}`}
            />
          </div>
        )}
        <Link
          to="/dashboard/orgs/$orgId/documents/$id"
          params={{ orgId, id: doc.id }}
          className="flex h-full flex-col rounded-xl focus-visible:outline-2 focus-visible:outline-ring"
          onKeyDown={(event) => {
            if (event.key === " ") {
              event.preventDefault();
              setPreview(doc.id);
            }
          }}
        >
          <div className="document-mat">
            <DocumentThumbnail orgId={orgId} doc={doc} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5 px-3 py-3">
            <div className="flex items-center gap-2 pr-6 max-sm:items-start max-sm:min-h-9">
              <Icon className="size-4 shrink-0 max-sm:mt-0.5" />
              <span
                title={doc.title}
                className="line-clamp-2 text-[13px] font-medium leading-[18px] tracking-[-0.01em] [overflow-wrap:anywhere] sm:line-clamp-1"
              >
                {doc.title}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-h-5 empty:hidden text-xs text-muted-foreground">
              {fileType && <span title="File type">{fileType}</span>}
              {added && (
                <span
                  className="flex items-center gap-1"
                  title={`Added ${formatInstantDate(doc.createdAt)}`}
                >
                  {!home && <CalendarPlusIcon className="size-3" />}
                  {added}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 empty:hidden text-xs text-muted-foreground">
              {typeName && (
                <span className="flex items-center gap-1 min-w-0" title="Document type">
                  <ShapesIcon className="size-3 shrink-0" />
                  <span className="truncate">{typeName}</span>
                </span>
              )}
              {docDate && (
                <span className="flex items-center gap-1 tabular-nums" title="Document date">
                  <CalendarIcon className="size-3 shrink-0" />
                  {docDate}
                </span>
              )}
            </div>
            {pathName ? (
              <span
                className="flex items-center gap-1 text-muted-foreground text-xs"
                title="Storage path"
              >
                <FolderIcon className="size-3 shrink-0" />
                <span className="min-w-0 truncate">{pathName}</span>
              </span>
            ) : null}
            <div className="flex flex-wrap items-center gap-1.5 empty:hidden text-muted-foreground text-xs">
              {!home && show("tags") && !doc.tags.length && (
                <span title="Tags" className="flex items-center gap-1">
                  <TagIcon className="size-3" />
                  {EMPTY_LABEL}
                </span>
              )}
              {showTags && (
                <>
                  {doc.tags.slice(0, 4).map((tag) => (
                    <TagChip
                      key={tag.id}
                      name={tag.name}
                      color={tag.color}
                      className="max-w-full"
                    />
                  ))}
                  {doc.tags.length > 4 && (
                    <span
                      title={doc.tags
                        .slice(4)
                        .map((tag) => tag.name)
                        .join(", ")}
                    >
                      +{doc.tags.length - 4}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </Link>
        <FileActions className="file-actions" orgId={orgId} doc={doc} onPreview={setPreview} />
      </li>
    );
  }

  return (
    <>
      <ul className="archive-grid">{documents.map(card)}</ul>
      <QuickPreview documents={documents} orgId={orgId} selected={preview} onSelect={setPreview} />
    </>
  );
}

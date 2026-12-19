import { Popover, PopoverContent, PopoverTrigger } from "@omnipaper/ui/components/popover";
import { useQuery } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { PickerList } from "@/components/picker-list";
import { type DocumentTag, useSetDocumentTags } from "@/features/documents/queries/documents";
import { TagChip } from "@/features/tags/components/tag-chip";
import { orgTagsQuery, useCreateTag } from "@/features/tags/queries/tags";

type TagPickerProps = {
  orgId: string;
  documentId: string;
  // The document's currently attached tags (server truth, from the detail query).
  tags: DocumentTag[];
  children?: React.ReactNode;
};

export function TagPicker({ orgId, documentId, tags = [], children }: TagPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const { data: orgTagsData } = useQuery(orgTagsQuery({ orgId }));
  const orgTags = orgTagsData?.tags ?? [];

  const selectedIds = new Set(tags.map((t) => t.id));

  // Whole tag set is replaced on every change (the API is a replace-set PUT), so each toggle/remove
  // sends the full next set. The mutation updates optimistically, so the chips reflect the change
  // instantly and we don't disable them while the write is in flight.
  const setTags = useSetDocumentTags(orgId, documentId);
  const createTag = useCreateTag(orgId);

  // Only the create path is guarded — it's not optimistic, and a double-fire would POST twice.
  const creating = createTag.isPending;

  // Quick-create then attach the new tag to this document, and clear the search box.
  function createAndAttach(name: string) {
    createTag.mutate(name, {
      onSuccess: ({ tag }) => {
        setTags.mutate([...tags, { id: tag.id, name: tag.name, color: tag.color }]);
        setSearch("");
      },
    });
  }

  function toggle(tag: DocumentTag) {
    const next = selectedIds.has(tag.id)
      ? tags.filter((t) => t.id !== tag.id)
      : [...tags, { id: tag.id, name: tag.name, color: tag.color }];
    setTags.mutate(next);
    setSearch("");
  }

  function remove(tagId: string) {
    setTags.mutate(tags.filter((t) => t.id !== tagId));
  }

  const query = search.trim().toLowerCase();
  const filtered = orgTags.filter((t) => t.name.toLowerCase().includes(query));
  // Case-insensitive: don't offer "create" when a tag with this name already exists.
  const canCreate = query.length > 0 && !orgTags.some((t) => t.name.toLowerCase() === query);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 px-2 py-1">
      {tags.map((tag) => (
        <TagChip key={tag.id} name={tag.name} color={tag.color} onRemove={() => remove(tag.id)} />
      ))}

      {children}
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            setSearch("");
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            id="doc-add-tag"
            type="button"
            className="flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-primary hover:bg-primary/5"
          >
            <Plus className="size-3.5" />
            Add tag
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 rounded-xl p-0 ring-border">
          <PickerList
            placeholder="Search or create…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              // Guard only against a double create-submit; tag toggles are optimistic and safe.
              if (e.key === "Enter" && canCreate && !creating) {
                e.preventDefault();
                createAndAttach(search.trim());
              }
            }}
          >
            {filtered.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggle(tag)}
                aria-pressed={selectedIds.has(tag.id)}
                className="picker-option"
              >
                <TagChip name={tag.name} color={tag.color} className="mr-auto shrink" />
                {selectedIds.has(tag.id) ? (
                  <Check className="size-3.5 shrink-0 text-primary" />
                ) : null}
              </button>
            ))}

            {canCreate ? (
              <button
                type="button"
                onClick={() => createAndAttach(search.trim())}
                disabled={creating}
                className="picker-option"
              >
                <Plus className="size-3.5" />
                Create “{search.trim()}”
              </button>
            ) : null}

            {filtered.length === 0 && !canCreate ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">No matching tags.</p>
            ) : null}
          </PickerList>
        </PopoverContent>
      </Popover>
    </div>
  );
}

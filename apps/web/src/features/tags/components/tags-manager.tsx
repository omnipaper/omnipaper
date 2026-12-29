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
import { Input } from "@omnipaper/ui/components/input";
import { Label } from "@omnipaper/ui/components/label";
import { Switch } from "@omnipaper/ui/components/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@omnipaper/ui/components/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleHelpIcon, Loader2Icon, PlusIcon, SearchIcon, SparklesIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  AiDescriptionField,
  DESCRIPTION_SUGGESTION_DELAY_MS,
  DESCRIPTION_SUGGESTION_MIN_NAME,
} from "@/components/settings/ai-description-field";
import { DescribeMissingButton } from "@/components/settings/describe-missing-button";
import { DescriptionCell } from "@/components/settings/description-cell";
import { RowActions, TableEmptyRow } from "@/components/settings/settings-table";
import { AiAssignMaster } from "@/features/ai-assign/components/ai-assign-master";
import { aiAssignQuery } from "@/features/ai-assign/queries/ai-assign";
import { TagChip } from "@/features/tags/components/tag-chip";
import {
  describeTag,
  type OrgTag,
  orgTagsQuery,
  saveTagDescription,
  tagDescriptionQuery,
  tagKeys,
  useDeleteTag,
  useImproveTagDescription,
  useSetTagAiEligible,
  useUpsertTag,
} from "@/features/tags/queries/tags";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const TAG_COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
] as const;

function randomTagColor(): string {
  return TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)] ?? TAG_COLORS[0];
}

export function TagsManager({ orgId }: { orgId: string }) {
  const { data, isPending, isError } = useQuery(orgTagsQuery({ orgId }));
  const aiQuery = useQuery(aiAssignQuery({ orgId }));
  const deleteTag = useDeleteTag(orgId);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<OrgTag | null>(null);

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(tag: OrgTag) {
    setEditing(tag);
    setDialogOpen(true);
  }

  const tags = data?.tags ?? [];
  const query = search.trim().toLowerCase();
  const filtered = query ? tags.filter((tag) => tag.name.toLowerCase().includes(query)) : tags;

  const setAiEligible = useSetTagAiEligible(orgId);
  const aiEnabled = aiQuery.data?.fields.tags.enabled ?? false;
  const columnCount = aiEnabled ? 5 : 4;

  let body: ReactNode;
  if (isPending) {
    body = (
      <TableEmptyRow colSpan={columnCount}>
        <Loader2Icon className="mx-auto size-5 animate-spin text-muted-foreground/50" />
      </TableEmptyRow>
    );
  } else if (isError) {
    body = (
      <TableEmptyRow colSpan={columnCount} className="text-destructive">
        Failed to load tags.
      </TableEmptyRow>
    );
  } else if (tags.length === 0) {
    body = <TableEmptyRow colSpan={columnCount}>No tags yet. Create your first one.</TableEmptyRow>;
  } else if (filtered.length === 0) {
    body = <TableEmptyRow colSpan={columnCount}>No tags match “{search}”.</TableEmptyRow>;
  } else {
    body = filtered.map((tag) => (
      <TableRow key={tag.id}>
        <TableCell>
          <TagChip color={tag.color} name={tag.name} />
        </TableCell>
        <TableCell className="text-muted-foreground">
          <DescriptionCell
            orgId={orgId}
            description={tag.description}
            author={tag.descriptionAuthor}
            proposal={tag.descriptionProposal}
          />
        </TableCell>
        <TableCell className="text-right text-muted-foreground tabular-nums">
          {tag.documentCount}
        </TableCell>
        {aiEnabled ? (
          <TableCell className="text-center">
            <Switch
              checked={tag.aiEligible}
              onCheckedChange={(next) => setAiEligible.mutate({ id: tag.id, aiEligible: next })}
              aria-label="AI assign"
            />
          </TableCell>
        ) : null}
        <TableCell className="text-right">
          <RowActions
            refreshDescription={{
              label: tag.name,
              current: tag.description,
              describe: () => describeTag(orgId, { id: tag.id, name: tag.name }),
              save: (patch) => saveTagDescription(orgId, tag.id, patch),
              onSaved: () => queryClient.invalidateQueries({ queryKey: tagKeys.lists(orgId) }),
            }}
            onEdit={() => openEdit(tag)}
            onDelete={() => deleteTag.mutate(tag.id)}
            disabled={deleteTag.isPending}
            deleteTitle={`Delete “${tag.name}”?`}
            deleteDescription={
              tag.documentCount > 0
                ? `Removes it from ${tag.documentCount} document${tag.documentCount === 1 ? "" : "s"}. This can't be undone.`
                : "This can't be undone."
            }
          />
        </TableCell>
      </TableRow>
    ));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <SearchIcon className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tags…"
            aria-label="Filter tags"
            className="pl-8"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <AiAssignMaster orgId={orgId} field="tags" variant="button" />
          <DescribeMissingButton
            noun="tags"
            items={tags.filter((tag) => !tag.description).map((t) => ({ id: t.id, label: t.name }))}
            describe={(item) => describeTag(orgId, { id: item.id, name: item.label })}
            descriptionKey={(item) =>
              tagDescriptionQuery({ orgId, id: item.id, name: item.label }).queryKey
            }
            save={(item, patch) => saveTagDescription(orgId, item.id, patch)}
            onSaved={() => queryClient.invalidateQueries({ queryKey: tagKeys.lists(orgId) })}
          />
          <Button onClick={openCreate}>
            <PlusIcon />
            New tag
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg bg-card border border-border/50 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Documents</TableHead>
              {aiEnabled ? (
                <TableHead className="w-28 text-center">
                  <span className="inline-flex items-center justify-center gap-1">
                    Used by AI
                    <span
                      className="cursor-help text-muted-foreground"
                      title="When off, AI won't assign this tag to documents."
                    >
                      <CircleHelpIcon className="size-3.5" aria-hidden="true" />
                    </span>
                  </span>
                </TableHead>
              ) : null}
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>{body}</TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          {dialogOpen ? (
            <TagDialogBody orgId={orgId} editing={editing} onDone={() => setDialogOpen(false)} />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TagDialogBody({
  orgId,
  editing,
  onDone,
}: {
  orgId: string;
  editing: OrgTag | null;
  onDone: () => void;
}) {
  const [name, setName] = useState(editing?.name ?? "");
  const [color, setColor] = useState(editing?.color ?? randomTagColor());
  const [description, setDescription] = useState(editing?.description ?? "");

  const upsert = useUpsertTag(orgId);
  const improve = useImproveTagDescription(orgId);
  const debouncedName = useDebouncedValue(name.trim(), DESCRIPTION_SUGGESTION_DELAY_MS);
  const suggestion = useQuery({
    ...tagDescriptionQuery({ orgId, id: editing?.id, name: debouncedName }),
    enabled: debouncedName.length >= DESCRIPTION_SUGGESTION_MIN_NAME && description === "",
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit tag" : "New tag"}</DialogTitle>
        <DialogDescription>
          {editing
            ? "Renaming or recoloring updates this tag on every document."
            : "An org-wide label members can apply to documents."}
        </DialogDescription>
      </DialogHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) {
            upsert.mutate(
              {
                id: editing?.id,
                name: name.trim(),
                color,
                description: description.trim() || null,
              },
              { onSuccess: onDone },
            );
          }
        }}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="tag-name" required>
            Name
          </Label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Tag color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="size-8 shrink-0 cursor-pointer rounded border bg-transparent"
            />
            <Input
              id="tag-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={50}
              placeholder="e.g. Invoice"
              autoFocus
              required
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="tag-description">Description</Label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-my-1 h-auto py-1 text-muted-foreground"
              disabled={!name.trim() || !description.trim() || improve.isPending}
              onClick={() =>
                improve.mutate(
                  { name: name.trim(), description: description.trim() },
                  { onSuccess: (data) => setDescription(data.description) },
                )
              }
            >
              {improve.isPending ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
              Improve with AI
            </Button>
          </div>
          <AiDescriptionField
            id="tag-description"
            value={description}
            onChange={setDescription}
            suggestion={suggestion.data}
            isSuggesting={suggestion.isFetching}
          />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" disabled={upsert.isPending || !name.trim()}>
            {upsert.isPending ? "Saving…" : editing ? "Save changes" : "Add tag"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

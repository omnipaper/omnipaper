import { canManageOrg } from "@omnipaper/permissions";
import { isValidStoragePath } from "@omnipaper/shared/storage-paths";
import { Input } from "@omnipaper/ui/components/input";
import { Label } from "@omnipaper/ui/components/label";
import { useQuery } from "@tanstack/react-query";
import { CalendarDaysIcon, FolderIcon, ShapesIcon, TagsIcon } from "lucide-react";
import { CreatableCombobox } from "@/components/creatable-combobox";
import {
  orgDocumentTypesQuery,
  useCreateDocumentType,
} from "@/features/document-types/queries/document-types";
import {
  type DocumentDetail,
  useUpdateDocumentMetadata,
} from "@/features/documents/queries/documents";
import { useOrgMember } from "@/features/organization/queries/organization";
import {
  orgStoragePathsQuery,
  useCreateStoragePath,
} from "@/features/storage-paths/queries/storage-paths";
import { TagPicker } from "@/features/tags/components/tag-picker";

type Props = Pick<DocumentDetail, "documentDate" | "documentType" | "storagePath" | "tags"> & {
  orgId: string;
  documentId: string;
  suggestions: ReadonlyMap<string, React.ReactNode>;
};

export function DocumentMetadataPanel({
  orgId,
  documentId,
  documentDate,
  documentType,
  storagePath,
  tags,
  suggestions,
}: Props) {
  const member = useOrgMember(orgId);
  const canManageTaxonomy = canManageOrg(member?.role);

  const { data: typesData } = useQuery(orgDocumentTypesQuery({ orgId }));
  const { data: pathsData } = useQuery(orgStoragePathsQuery({ orgId }));
  const types = typesData?.documentTypes ?? [];
  const paths = pathsData?.storagePaths ?? [];

  const showType = !documentType && suggestions.has("documentType");
  const showPath = !storagePath && suggestions.has("storagePath");
  const patch = useUpdateDocumentMetadata(orgId, documentId);

  const createType = useCreateDocumentType(orgId);
  const createPath = useCreateStoragePath(orgId);

  return (
    <div className="flex flex-col gap-1">
      <div className="metadata-row">
        <div className="flex flex-wrap items-center gap-1.5">
          <Label htmlFor="doc-date" className="text-[13px] text-muted-foreground">
            <CalendarDaysIcon className="size-4" />
            Date
          </Label>
        </div>
        <Input
          id="doc-date"
          aria-label="Document date"
          type="date"
          key={documentDate ?? ""}
          defaultValue={documentDate ?? ""}
          onChange={(e) => {
            const value = e.target.value;
            if (value !== (documentDate ?? "")) {
              const next = value || null;
              patch.mutate({
                body: { documentDate: next },
                optimistic: { documentDate: next },
              });
            }
          }}
        />
        {suggestions.get("documentDate")}
      </div>

      <div
        className={
          showType
            ? "metadata-row grid-cols-[31%_minmax(0,1fr)_2rem]! [&>button>span]:hidden"
            : "metadata-row"
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Label htmlFor="doc-type" className="text-[13px] text-muted-foreground">
            <ShapesIcon className="size-4" />
            Type
          </Label>
        </div>
        {showType && suggestions.get("documentType")}
        <CreatableCombobox
          triggerId="doc-type"
          aria-label="Document type"
          items={types.map((type) => ({ id: type.id, label: type.name }))}
          value={documentType?.id ?? null}
          onSelect={(id) => {
            const selected = id ? (types.find((t) => t.id === id) ?? null) : null;
            patch.mutate({
              body: { documentTypeId: id },
              optimistic: {
                documentType: selected ? { id: selected.id, name: selected.name } : null,
              },
            });
          }}
          placeholder="Select type"
          searchPlaceholder="Search or create type…"
          canCreate={canManageTaxonomy}
          onCreate={(name) =>
            createType.mutate(name, {
              onSuccess: ({ documentType: created }) =>
                patch.mutate({
                  body: { documentTypeId: created.id },
                  optimistic: { documentType: { id: created.id, name: created.name } },
                }),
            })
          }
          pending={createType.isPending}
        />
        {!showType && suggestions.get("documentType")}
      </div>

      <div
        className={
          showPath
            ? "metadata-row grid-cols-[31%_minmax(0,1fr)_2rem]! [&>button>span]:hidden"
            : "metadata-row"
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Label htmlFor="doc-path" className="text-[13px] text-muted-foreground">
            <FolderIcon className="size-4" />
            Folder
          </Label>
        </div>
        {showPath && suggestions.get("storagePath")}
        <CreatableCombobox
          triggerId="doc-path"
          aria-label="Storage path"
          items={paths.map((path) => ({ id: path.id, label: path.path }))}
          value={storagePath?.id ?? null}
          onSelect={(id) => {
            const selected = id ? (paths.find((p) => p.id === id) ?? null) : null;
            patch.mutate({
              body: { storagePathId: id },
              optimistic: {
                storagePath: selected ? { id: selected.id, path: selected.path } : null,
              },
            });
          }}
          placeholder="Choose folder"
          searchPlaceholder="Search or create path… (/Finance/2024)"
          canCreate={canManageTaxonomy}
          onCreate={(path) =>
            createPath.mutate(path, {
              onSuccess: ({ storagePath: created }) =>
                patch.mutate({
                  body: { storagePathId: created.id },
                  optimistic: { storagePath: { id: created.id, path: created.path } },
                }),
            })
          }
          validateCreate={isValidStoragePath}
          pending={createPath.isPending}
        />
        {!showPath && suggestions.get("storagePath")}
      </div>

      <div className="metadata-row">
        <div className="flex min-h-9 flex-wrap items-center gap-1.5 self-start">
          <Label htmlFor="doc-add-tag" className="text-[13px] text-muted-foreground">
            <TagsIcon className="size-4" />
            Tags
          </Label>
        </div>
        <TagPicker orgId={orgId} documentId={documentId} tags={tags}>
          {suggestions.get("tags")}
        </TagPicker>
      </div>
    </div>
  );
}

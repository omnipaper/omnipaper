import { cn } from "@omnipaper/ui/lib/utils";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FilesIcon, LayoutGridIcon, ListIcon, SearchXIcon } from "lucide-react";
import { DocumentsEmptyState } from "@/features/documents/components/document-list";
import { DocumentTable } from "@/features/documents/components/document-table";
import { InfiniteScrollSentinel } from "@/features/documents/components/infinite-scroll-sentinel";
import { ActiveFilterChip } from "@/features/documents/filters/active-filter-chip";
import { AddFilterMenu } from "@/features/documents/filters/add-filter-menu";
import { useDocumentFilterFields } from "@/features/documents/filters/fields";
import { FilterFieldChip } from "@/features/documents/filters/filter-field-chip";
import { useDocumentFilters } from "@/features/documents/filters/use-document-filters";
import {
  useDocumentSearch,
  useDocumentSearchPatch,
} from "@/features/documents/filters/use-document-search";
import { documentsListQuery } from "@/features/documents/queries/documents";
import { DocumentCards } from "./document-cards";
import { DocumentsLoading, DocumentError } from "./document-states";
import { HomeFolders } from "./folder-tiles";

export function HomeView({ orgId }: { orgId: string }) {
  const search = useDocumentSearch();
  const fields = useDocumentFilterFields(orgId);
  const patch = useDocumentSearchPatch();
  const view = search.view ?? "gallery";

  const { filters, setValue, remove, clearAll } = useDocumentFilters();

  const query = search.q ?? "";
  const { data, isPending, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery(documentsListQuery({ orgId, query, filters }));

  const pinnedFilterKeys = ["documentType", "tags", "createdAt"];
  const pinnedFields = fields.filter((f) => pinnedFilterKeys.includes(f.key));
  const menuFields = fields.filter((f) => !pinnedFilterKeys.includes(f.key));
  const menuFieldByKey = new Map(menuFields.map((f) => [f.key, f]));
  const activeEntries = Object.entries(filters);
  const documents = data?.pages.flatMap((p) => p.documents) ?? [];
  const hasCriteria = query.length > 0 || activeEntries.length > 0;

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {pinnedFields.map((field) => (
          <FilterFieldChip
            key={field.key}
            field={field.key === "documentType" ? { ...field, label: "Type" } : field}
            value={filters[field.key]}
            onChange={(next) => (next ? setValue(field.key, next) : remove(field.key))}
          />
        ))}
        {activeEntries.map(([key, value]) => {
          const field = menuFieldByKey.get(key);
          if (!field) {
            return null;
          }
          return (
            <ActiveFilterChip
              key={key}
              field={field}
              value={value}
              onChange={(next) => (next ? setValue(key, next) : remove(key))}
              onRemove={() => remove(key)}
            />
          );
        })}
        {menuFields.length > 0 ? (
          <AddFilterMenu
            fields={menuFields}
            filters={filters}
            onChange={(key, value) => (value ? setValue(key, value) : remove(key))}
          />
        ) : null}
        {activeEntries.length > 0 ? (
          <button
            type="button"
            onClick={clearAll}
            className="text-muted-foreground text-xs hover:text-foreground"
          >
            Clear all
          </button>
        ) : null}
      </div>
    </div>
  );

  const sentinel = (
    <InfiniteScrollSentinel
      hasNextPage={hasNextPage}
      isFetchingNextPage={isFetchingNextPage}
      fetchNextPage={fetchNextPage}
    />
  );
  return (
    <div className="archive-page">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="archive-title">{hasCriteria ? "Search results" : "Home"}</h1>
          <ViewToggle view={view} onChange={(next) => patch({ view: next })} />
        </div>
        {toolbar}
      </div>
      {!hasCriteria && <HomeFolders orgId={orgId} />}
      {isPending ? (
        <DocumentsLoading view={view} />
      ) : isError ? (
        <DocumentError message="Could not load documents" onRetry={() => refetch()} />
      ) : documents.length === 0 ? (
        <DocumentsEmptyState
          Icon={hasCriteria ? SearchXIcon : FilesIcon}
          title={hasCriteria ? "No matching documents" : "No documents yet"}
          hint={
            hasCriteria
              ? "Try adjusting your search or filters."
              : "Drag a file anywhere, or use the Upload button to add your first one."
          }
        />
      ) : (
        <>
          <section className="flex flex-col gap-3">
            {!hasCriteria && <h2 className="section-title">Recently added</h2>}
            {view === "list" ? (
              <DocumentTable orgId={orgId} documents={documents} columns={["tags", "added"]} />
            ) : (
              <DocumentCards home orgId={orgId} documents={documents} />
            )}
          </section>
          {sentinel}
        </>
      )}
    </div>
  );
}

const VIEW_MODES = [
  { mode: "list", label: "List", icon: ListIcon },
  { mode: "gallery", label: "Gallery", icon: LayoutGridIcon },
] as const;

type HomeViewMode = (typeof VIEW_MODES)[number]["mode"];
function ViewToggle({
  view,
  onChange,
}: {
  view: HomeViewMode;
  onChange: (view: HomeViewMode) => void;
}) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-muted p-0.5">
      {VIEW_MODES.map(({ mode, label, icon: Icon }) => (
        <button
          key={label}
          title={label}
          type="button"
          aria-label={label}
          aria-pressed={view === mode}
          onClick={() => onChange(mode)}
          className={cn(
            "flex h-7 w-8 items-center justify-center rounded-md transition-colors",
            view === mode
              ? "bg-card text-primary shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

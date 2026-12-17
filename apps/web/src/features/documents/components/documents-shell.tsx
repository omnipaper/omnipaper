import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ActiveFilterChips, FilterActions } from "@/features/documents/filters/filter-bar";
import { SelectionBar } from "@/features/documents/selection/selection-bar";
import { orgSavedViewsQuery } from "@/features/saved-views/queries/saved-views";
import { useDocumentSearch } from "../filters/use-document-search";

export function DocumentsShell({
  orgId,
  fileView = false,
  children,
}: {
  orgId: string;
  fileView?: boolean;
  children: ReactNode;
}) {
  const { savedView } = useDocumentSearch();
  const { data } = useQuery(orgSavedViewsQuery({ orgId }));
  const title = data?.savedViews.find((view) => view.id === savedView)?.name;
  return (
    <div className="archive-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="archive-title">{fileView ? "Folders" : (title ?? "All documents")}</h1>
        <FilterActions orgId={orgId} fileView={fileView} />
      </div>
      <div className="flex flex-col gap-3">
        <ActiveFilterChips orgId={orgId} fileView={fileView} />
        <SelectionBar orgId={orgId} />
        {children}
      </div>
    </div>
  );
}

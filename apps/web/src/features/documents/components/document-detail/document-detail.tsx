import { hasOrgPermission } from "@omnipaper/permissions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@omnipaper/ui/components/alert-dialog";
import { Button } from "@omnipaper/ui/components/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@omnipaper/ui/components/tabs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon, DownloadIcon, FileWarningIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { ActivityTab } from "@/features/documents/components/document-detail/activity-tab";
import { DetailNav } from "@/features/documents/components/document-detail/detail-nav";
import { DetailsTab } from "@/features/documents/components/document-detail/details-tab";
import { OcrTab } from "@/features/documents/components/document-detail/ocr-tab";
import { DocumentPreview, PreviewSkeleton } from "@/features/documents/components/document-preview";
import { getLastListSearch, lastListRoute } from "@/features/documents/filters/last-list-search";
import { removeFromNavigationSet } from "@/features/documents/navigation/navigation-set";
import { useDocumentNavigation } from "@/features/documents/navigation/use-document-navigation";
import {
  DocumentNotFoundError,
  documentDetailQuery,
  documentDownloadQuery,
  documentKeys,
  useDeleteDocument,
} from "@/features/documents/queries/documents";
import { pushRecent, removeRecent } from "@/features/documents/recent/recent-documents-store";
import { useOrgMember } from "@/features/organization/queries/organization";
import { fileTypeLabel, formatInstantDate } from "@/lib/format";
import { DocumentError } from "../document-states";
import { fileTypeIcon } from "../document-thumbnail";
import { downloadDocument } from "../file-actions";
import { DocumentTitle } from "./document-title";

export function DocumentDetail({ orgId, id }: { orgId: string; id: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const member = useOrgMember(orgId);
  const canDelete = hasOrgPermission(member?.role, { documents: ["delete"] });
  const navigation = useDocumentNavigation({ orgId, id });

  const { data, isPending, isError, error } = useQuery(documentDetailQuery({ orgId, id }));
  const { data: previewData, isError: isPreviewError } = useQuery(
    documentDownloadQuery({ orgId, id }),
  );

  // The preview holds a presigned URL that eventually expires; on a load failure, drop it so the
  // next render fetches a fresh one from the API.
  const [attempt, setAttempt] = useState(0);
  const refreshPreview = async () => {
    await queryClient.invalidateQueries({ queryKey: documentKeys.download({ orgId, id }) });
    setAttempt((n) => n + 1);
  };

  const deleteDocument = useDeleteDocument(orgId);

  // Both ways out of a document (Back, post-delete) return to the list exactly as the user left
  // it — filters, sort, savedView — not the bare collection. Falls back to {} on a fresh tab.
  const backSearch = getLastListSearch(orgId);

  // Record this doc as "open" once the detail actually loads — that's a confirmed open (not a 404,
  // and it catches direct-URL / back-forward navigation a click handler would miss). Keyed on the
  // title so it fires once per open, NOT on every OCR refetch (the detail re-polls every 3s while
  // processing); revisiting an already-open doc is a no-op in the store anyway.
  const openTitle = data?.document.title;
  const openMimeType = data?.document.mimeType;
  useEffect(() => {
    if (openTitle === undefined) return;
    pushRecent(orgId, { id, title: openTitle, mimeType: openMimeType });
  }, [orgId, id, openTitle, openMimeType]);

  // A confirmed 404 means the doc was deleted elsewhere (another browser tab, another user) — the
  // session tab is a dead pointer, so close it. Transient failures keep the tab.
  const notFound = isError && error instanceof DocumentNotFoundError;
  useEffect(() => {
    if (notFound) {
      removeRecent(orgId, id);
    }
  }, [notFound, orgId, id]);

  if (isPending) {
    return (
      <div data-fullbleed className="flex flex-1 flex-col lg:flex-row">
        <div className="space-y-6 p-5 motion-safe:animate-pulse lg:order-last lg:w-[360px] xl:w-[390px]">
          <div className="h-5 w-2/3 rounded bg-muted" />
          <div className="h-3 w-1/2 rounded bg-muted" />
          <div className="h-9 border-b" />
        </div>
        <div className="paper-surface flex-1 p-4 xl:p-8">
          <PreviewSkeleton />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <FileWarningIcon className="size-6" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="font-medium text-foreground">
            {notFound ? "Document not found" : "Failed to load document"}
          </p>
          <p className="max-w-xs text-muted-foreground text-sm">
            {notFound
              ? "This document may have been deleted or you don't have access to it."
              : "There was a problem communicating with the server. Please try again later."}
          </p>
        </div>
        <Button variant="outline" asChild className="mt-2">
          <Link to={lastListRoute(orgId)} params={{ orgId }} search={backSearch}>
            <ArrowLeftIcon />
            Back to documents
          </Link>
        </Button>
      </div>
    );
  }

  const doc = data.document;
  const FileIcon = fileTypeIcon(doc.mimeType);

  return (
    <div
      data-fullbleed
      className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden"
    >
      {/* Info panel — header of actions + tabbed metadata. Owns its own scroll on lg. */}
      <div className="flex flex-col border-b lg:order-last lg:w-[360px] xl:w-[390px] lg:shrink-0 lg:overflow-hidden lg:border-l lg:border-b-0">
        <div className="flex shrink-0 flex-col gap-4 px-5 pt-3 pb-4">
          <div className="-mx-1 flex items-center justify-between gap-2 text-muted-foreground">
            <DetailNav orgId={orgId} navigation={navigation} />
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                title="Download"
                aria-label="Download"
                onClick={() => downloadDocument({ orgId, id })}
              >
                <DownloadIcon />
              </Button>
              {canDelete ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete document"
                      className="hover:bg-destructive/10 hover:text-destructive focus-visible:text-destructive"
                      aria-label="Delete document"
                      disabled={deleteDocument.isPending}
                    >
                      <Trash2Icon />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this document?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This permanently removes “{doc.title}” and its extracted text. This can’t be
                        undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() =>
                          deleteDocument.mutate(id, {
                            onSuccess: () => {
                              if (navigation.known) {
                                removeFromNavigationSet(orgId, id);
                                if (navigation.nextId) {
                                  navigate({
                                    to: "/dashboard/orgs/$orgId/documents/$id",
                                    params: { orgId, id: navigation.nextId },
                                  });
                                } else {
                                  navigate({ to: "/dashboard/orgs/$orgId", params: { orgId } });
                                }
                                return;
                              }
                              navigate({
                                to: lastListRoute(orgId),
                                params: { orgId },
                                search: backSearch,
                              });
                            },
                          })
                        }
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : null}
            </div>
          </div>
          <div className="flex flex-col items-start gap-2">
            <DocumentTitle key={id} orgId={orgId} documentId={id} title={doc.title} />
            <p className="flex items-center gap-1.5 text-muted-foreground text-xs">
              <FileIcon className="size-3.5" />
              {fileTypeLabel(doc.mimeType)} <span>·</span> Added {formatInstantDate(doc.createdAt)}
            </p>
          </div>
        </div>

        <Tabs defaultValue="details" className="flex flex-col gap-0 lg:min-h-0 lg:flex-1">
          <TabsList
            variant="line"
            className="document-tabs w-full justify-start gap-5 border-b px-5"
          >
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="ocr">OCR</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
          <div className="px-5 py-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <TabsContent value="details">
              <DetailsTab
                orgId={orgId}
                documentId={id}
                documentDate={doc.documentDate}
                documentType={doc.documentType}
                storagePath={doc.storagePath}
                tags={doc.tags}
                customProperties={doc.customProperties}
              />
            </TabsContent>
            <TabsContent value="ocr">
              <OcrTab
                orgId={orgId}
                documentId={id}
                ocrStatus={doc.ocrStatus}
                ocrText={doc.ocrText}
                ocrSupported={doc.ocrSupported}
              />
            </TabsContent>
            <TabsContent value="activity">
              <ActivityTab orgId={orgId} documentId={id} />
            </TabsContent>
          </div>
        </Tabs>
      </div>

      {/* Preview pane — fills the rest, scrolls independently on lg. */}
      <div className="paper-surface lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto max-w-3xl p-4 xl:p-8">
          {isPreviewError ? (
            <DocumentError message="Could not prepare preview" onRetry={refreshPreview} />
          ) : (
            <DocumentPreview
              key={attempt}
              url={previewData?.downloadUrl}
              mimeType={doc.mimeType}
              title={doc.title}
              onRetry={refreshPreview}
            />
          )}
        </div>
      </div>
    </div>
  );
}

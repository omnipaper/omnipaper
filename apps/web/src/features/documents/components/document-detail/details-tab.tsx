import { Separator } from "@omnipaper/ui/components/separator";
import { useQuery } from "@tanstack/react-query";
import { CustomPropertyFields } from "@/features/custom-properties/components/custom-property-fields";
import { orgPropertyDefinitionsQuery } from "@/features/custom-properties/queries/custom-properties";
import { DocumentMetadataPanel } from "@/features/documents/components/document-metadata-panel";
import type { DocumentDetail } from "@/features/documents/queries/documents";
import { useDocumentSuggestions } from "./document-suggestions";

type Props = Pick<
  DocumentDetail,
  "documentDate" | "documentType" | "storagePath" | "tags" | "customProperties"
> & {
  orgId: string;
  documentId: string;
};

export function DetailsTab({
  orgId,
  documentId,
  documentDate,
  documentType,
  storagePath,
  tags,
  customProperties,
}: Props) {
  const { data: definitionsData } = useQuery(orgPropertyDefinitionsQuery({ orgId }));
  const suggestions = useDocumentSuggestions({ orgId, documentId, tags });
  const hasProperties = (definitionsData?.definitions.length ?? 0) > 0;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        {suggestions.get("title") && (
          <div className="flex items-center text-xs text-muted-foreground">
            Title {suggestions.get("title")}
          </div>
        )}
        <DocumentMetadataPanel
          suggestions={suggestions}
          orgId={orgId}
          documentId={documentId}
          documentDate={documentDate}
          documentType={documentType}
          storagePath={storagePath}
          tags={tags}
        />
      </section>

      {hasProperties ? (
        <>
          <Separator />
          <section aria-label="Custom properties">
            <CustomPropertyFields
              suggestions={suggestions}
              orgId={orgId}
              documentId={documentId}
              values={customProperties}
            />
          </section>
        </>
      ) : null}
    </div>
  );
}

import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Database } from "../client";
import { documents, documentsTags } from "../schema";

const EXCERPT_CHARS = 300;

export type CatalogExampleKind = "tag" | "documentType" | "storagePath";

export type GetCatalogExampleDocumentsParams = {
  organizationId: string;
  kind: CatalogExampleKind;
  id: string;
  limit: number;
};

// The newest documents filed under a tag, document type or storage path, as a title and the start
// of the extracted text. Used to show a model what an entry is used for in practice.
export async function getCatalogExampleDocuments(
  db: Database,
  params: GetCatalogExampleDocumentsParams,
) {
  const columns = {
    title: documents.title,
    excerpt: sql<string>`left(${documents.ocrText}, ${EXCERPT_CHARS})`,
  };
  const inOrg = and(
    eq(documents.organizationId, params.organizationId),
    isNotNull(documents.ocrText),
  );

  if (params.kind === "tag") {
    return db
      .select(columns)
      .from(documentsTags)
      .innerJoin(documents, eq(documentsTags.documentId, documents.id))
      .where(and(eq(documentsTags.tagId, params.id), inOrg))
      .orderBy(desc(documents.createdAt))
      .limit(params.limit);
  }

  const owner =
    params.kind === "documentType"
      ? eq(documents.documentTypeId, params.id)
      : eq(documents.storagePathId, params.id);
  return db
    .select(columns)
    .from(documents)
    .where(and(owner, inOrg))
    .orderBy(desc(documents.createdAt))
    .limit(params.limit);
}

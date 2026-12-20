import { and, desc, eq, exists, isNotNull, sql } from "drizzle-orm";
import type { Database } from "../client";
import {
  customPropertySelectOptions,
  documentCustomPropertyValues,
  documentFieldChanges,
  documents,
  documentsTags,
} from "../schema";

const EXCERPT_CHARS = 300;

export type CatalogExampleKind = "tag" | "documentType" | "storagePath";

export type GetCatalogExampleDocumentsParams = {
  organizationId: string;
  kind: CatalogExampleKind;
  id: string;
  limit: number;
};

// Documents filed under a tag, document type or storage path, as a title and the start of the
// extracted text. Used to show a model what an entry is used for in practice. Documents a person
// edited come first: their filing was looked at, so they are the better evidence.
export async function getCatalogExampleDocuments(
  db: Database,
  params: GetCatalogExampleDocumentsParams,
) {
  const columns = {
    title: documents.title,
    excerpt: sql<string>`left(${documents.ocrText}, ${EXCERPT_CHARS})`,
  };
  const editedByPerson = exists(
    db
      .select({ id: documentFieldChanges.id })
      .from(documentFieldChanges)
      .where(
        and(
          eq(documentFieldChanges.documentId, documents.id),
          eq(documentFieldChanges.source, "human"),
        ),
      ),
  );
  const order = [desc(sql`${editedByPerson}`), desc(documents.createdAt)];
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
      .orderBy(...order)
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
    .orderBy(...order)
    .limit(params.limit);
}

// The newest values a custom property holds, as text. Shows a model what the field is used for.
export async function getCustomPropertyExampleValues(
  db: Database,
  params: { definitionId: string; limit: number },
) {
  const rows = await db
    .select({
      value: sql<string | null>`coalesce(
        ${customPropertySelectOptions.label},
        ${documentCustomPropertyValues.valueText},
        ${documentCustomPropertyValues.valueNumber}::text,
        ${documentCustomPropertyValues.valueDate}::text,
        ${documentCustomPropertyValues.valueBool}::text
      )`,
    })
    .from(documentCustomPropertyValues)
    .leftJoin(
      customPropertySelectOptions,
      eq(documentCustomPropertyValues.selectOptionId, customPropertySelectOptions.id),
    )
    .where(eq(documentCustomPropertyValues.definitionId, params.definitionId))
    .orderBy(desc(documentCustomPropertyValues.updatedAt))
    .limit(params.limit);

  return rows.flatMap((row) => (row.value ? [row.value] : []));
}

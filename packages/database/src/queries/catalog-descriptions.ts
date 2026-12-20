import type { CatalogKind, DescriptionAuthor } from "@omnipaper/shared/catalog-descriptions";
import { and, count, desc, eq } from "drizzle-orm";
import { user } from "../auth-schema";
import type { Database } from "../client";
import {
  catalogDescriptions,
  documentCustomPropertyValues,
  documents,
  documentsTags,
} from "../schema";

type CatalogEntry = { kind: CatalogKind; entryId: string };

async function getCatalogEntryDocumentCount(db: Database, { kind, entryId }: CatalogEntry) {
  const counted = {
    documentType: () =>
      db.select({ total: count() }).from(documents).where(eq(documents.documentTypeId, entryId)),
    storagePath: () =>
      db.select({ total: count() }).from(documents).where(eq(documents.storagePathId, entryId)),
    tag: () =>
      db.select({ total: count() }).from(documentsTags).where(eq(documentsTags.tagId, entryId)),
    customProperty: () =>
      db
        .select({ total: count() })
        .from(documentCustomPropertyValues)
        .where(eq(documentCustomPropertyValues.definitionId, entryId)),
  };
  const [row] = await counted[kind]();

  return row?.total ?? 0;
}

export type CreateCatalogDescriptionInput = CatalogEntry & {
  organizationId: string;
  text: string | null;
  author: DescriptionAuthor;
  createdBy: string | null;
};

export async function createCatalogDescription(db: Database, input: CreateCatalogDescriptionInput) {
  await db.insert(catalogDescriptions).values({
    ...input,
    documentCount: await getCatalogEntryDocumentCount(db, input),
  });
}

// Who wrote the description each entry of one kind has now, keyed by entry id.
export async function getCurrentCatalogDescriptions(
  db: Database,
  params: { organizationId: string; kind: CatalogKind },
) {
  return db
    .selectDistinctOn([catalogDescriptions.entryId], {
      entryId: catalogDescriptions.entryId,
      author: catalogDescriptions.author,
      authorName: user.name,
      createdAt: catalogDescriptions.createdAt,
    })
    .from(catalogDescriptions)
    .leftJoin(user, eq(catalogDescriptions.createdBy, user.id))
    .where(
      and(
        eq(catalogDescriptions.organizationId, params.organizationId),
        eq(catalogDescriptions.kind, params.kind),
        eq(catalogDescriptions.status, "applied"),
      ),
    )
    .orderBy(catalogDescriptions.entryId, desc(catalogDescriptions.createdAt));
}

// Entries that ever had a description recorded, by a person or the AI. An entry in this list with
// an empty description was cleared on purpose.
export async function getCatalogEntryIdsWithHistory(
  db: Database,
  params: { organizationId: string },
) {
  const rows = await db
    .selectDistinct({ entryId: catalogDescriptions.entryId })
    .from(catalogDescriptions)
    .where(eq(catalogDescriptions.organizationId, params.organizationId));

  return rows.map((row) => row.entryId);
}

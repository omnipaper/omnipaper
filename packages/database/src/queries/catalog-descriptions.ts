import type {
  CatalogKind,
  DescriptionAuthor,
  DescriptionStatus,
} from "@omnipaper/shared/catalog-descriptions";
import { and, asc, count, desc, eq } from "drizzle-orm";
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
  status?: DescriptionStatus;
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

// Every history row of an organization, oldest first.
export async function getCatalogDescriptionHistory(
  db: Database,
  params: { organizationId: string },
) {
  return db
    .select()
    .from(catalogDescriptions)
    .where(eq(catalogDescriptions.organizationId, params.organizationId))
    .orderBy(asc(catalogDescriptions.createdAt));
}

export async function getCatalogDescriptionProposals(
  db: Database,
  params: { organizationId: string },
) {
  return db
    .select({
      id: catalogDescriptions.id,
      kind: catalogDescriptions.kind,
      entryId: catalogDescriptions.entryId,
      text: catalogDescriptions.text,
    })
    .from(catalogDescriptions)
    .where(
      and(
        eq(catalogDescriptions.organizationId, params.organizationId),
        eq(catalogDescriptions.status, "proposed"),
      ),
    );
}

// Settles a waiting proposal. An accepted one becomes the description written now and approved
// by that user; `resolvedBy` is null when a newer edit made the proposal obsolete.
export async function resolveCatalogDescriptionProposals(
  db: Database,
  params: {
    organizationId: string;
    status: "applied" | "rejected";
    resolvedBy: string | null;
  } & ({ id: string } | { kind: CatalogKind; entryId: string }),
) {
  const target =
    "id" in params
      ? eq(catalogDescriptions.id, params.id)
      : and(
          eq(catalogDescriptions.kind, params.kind),
          eq(catalogDescriptions.entryId, params.entryId),
        );

  return db
    .update(catalogDescriptions)
    .set({ status: params.status, createdBy: params.resolvedBy, createdAt: new Date() })
    .where(
      and(
        eq(catalogDescriptions.organizationId, params.organizationId),
        eq(catalogDescriptions.status, "proposed"),
        target,
      ),
    )
    .returning();
}

import { db } from "@omnipaper/database/client";
import {
  createCatalogDescription,
  getCatalogDescriptionProposals,
  getCurrentCatalogDescriptions,
  resolveCatalogDescriptionProposals,
} from "@omnipaper/database/queries/catalog-descriptions";
import type { CatalogKind, DescriptionAuthor } from "@omnipaper/shared/catalog-descriptions";

type DescriptionEdit = {
  organizationId: string;
  kind: CatalogKind;
  entryId: string;
  previous: string | null;
  // Undefined when the request did not touch the description.
  next: string | null | undefined;
  // "ai" when the user saved the AI's text as it was; they still approved it, so userId is set.
  author?: DescriptionAuthor;
  userId: string | null;
};

// Records a description saved in settings, so later steps know who wrote it and when.
export async function recordDescriptionEdit(edit: DescriptionEdit) {
  if (edit.next === undefined) {
    return;
  }
  const text = edit.next || null;
  if (text === (edit.previous || null)) {
    return;
  }

  const entry = { organizationId: edit.organizationId, kind: edit.kind, entryId: edit.entryId };
  // A proposal was written against the old text, so a newer edit makes it obsolete.
  await resolveCatalogDescriptionProposals(db, { ...entry, status: "rejected", resolvedBy: null });
  await createCatalogDescription(db, {
    ...entry,
    text,
    author: edit.author ?? "human",
    createdBy: edit.userId,
  });
}

export async function withDescriptionAuthors<Entry extends { id: string }>(
  scope: { organizationId: string; kind: CatalogKind },
  entries: Entry[],
) {
  const current = await getCurrentCatalogDescriptions(db, scope);
  const byEntry = new Map(current.map((row) => [row.entryId, row]));
  const proposals = await getCatalogDescriptionProposals(db, scope);
  const proposalByEntry = new Map(proposals.map((row) => [row.entryId, row]));

  return entries.map((entry) => {
    const row = byEntry.get(entry.id);

    return {
      ...entry,
      descriptionAuthor: row
        ? { author: row.author, name: row.authorName, writtenAt: row.createdAt }
        : null,
      descriptionProposal: proposalByEntry.get(entry.id) ?? null,
    };
  });
}

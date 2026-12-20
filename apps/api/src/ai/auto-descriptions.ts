import { db } from "@omnipaper/database/client";
import {
  createCatalogDescription,
  getCatalogEntryIdsWithHistory,
} from "@omnipaper/database/queries/catalog-descriptions";
import {
  getOrgPropertyDefinition,
  getOrgPropertyDefinitions,
  updatePropertyDefinition,
} from "@omnipaper/database/queries/custom-properties";
import {
  getOrgDocumentType,
  getOrgDocumentTypes,
  updateDocumentType,
} from "@omnipaper/database/queries/document-types";
import {
  getOrgStoragePath,
  getOrgStoragePaths,
  updateStoragePath,
} from "@omnipaper/database/queries/storage-paths";
import { getOrgTag, getOrgTags, updateTag } from "@omnipaper/database/queries/tags";
import { getAiRuntimeConfig, getAutoDescriptions } from "@omnipaper/settings/ai-settings";
import { CATALOG_KINDS, type CatalogKind } from "@omnipaper/shared/catalog-descriptions";
import { taskLogger } from "../logger";
import { writeFieldDescription } from "./field-description";

// Fewer documents than this say too little about what an entry is for.
const MIN_DOCUMENTS = 3;
// Per organization and night, so a large catalog fills in over a few days instead of firing
// hundreds of model calls at once.
const MAX_PER_RUN = 20;

type CatalogEntry = {
  id: string;
  name: string;
  description: string | null;
  documentCount: number;
  // False when the classifier never sees the entry, so a description would go unused.
  aiEligible: boolean;
  details?: string;
};

type CatalogSource = {
  list: (organizationId: string) => Promise<CatalogEntry[]>;
  // The description as it is right now; a person may have written one since the list was read.
  currentDescription: (organizationId: string, id: string) => Promise<string | null | undefined>;
  save: (organizationId: string, id: string, description: string) => Promise<unknown>;
};

const SOURCES: Record<CatalogKind, CatalogSource> = {
  documentType: {
    list: (organizationId) => getOrgDocumentTypes(db, { organizationId }),
    currentDescription: async (organizationId, id) =>
      (await getOrgDocumentType(db, { organizationId, id }))?.description,
    save: (organizationId, id, description) =>
      updateDocumentType(db, { organizationId, id, description }),
  },
  storagePath: {
    list: async (organizationId) =>
      (await getOrgStoragePaths(db, { organizationId })).map((p) => ({ ...p, name: p.path })),
    currentDescription: async (organizationId, id) =>
      (await getOrgStoragePath(db, { organizationId, id }))?.description,
    save: (organizationId, id, description) =>
      updateStoragePath(db, { organizationId, id, description }),
  },
  tag: {
    list: (organizationId) => getOrgTags(db, { organizationId }),
    currentDescription: async (organizationId, id) =>
      (await getOrgTag(db, { organizationId, id }))?.description,
    save: (organizationId, id, description) => updateTag(db, { organizationId, id, description }),
  },
  customProperty: {
    list: async (organizationId) =>
      (await getOrgPropertyDefinitions(db, { organizationId })).map((row) => ({
        id: row.definition.id,
        name: row.definition.name,
        description: row.definition.description,
        documentCount: row.documentCount,
        aiEligible: true,
        details: `Value type: ${row.definition.type}`,
      })),
    currentDescription: async (organizationId, id) =>
      (await getOrgPropertyDefinition(db, { organizationId, id }))?.definition.description,
    save: (organizationId, id, description) =>
      updatePropertyDefinition(db, { organizationId, id, description }),
  },
};

// Writes a first description for catalog entries that have none and enough documents to learn
// from. Entries that ever had a description are left alone: an empty one was cleared on purpose.
export async function describeMissingCatalogEntries(organizationId: string) {
  if (!(await getAutoDescriptions()) || !(await getAiRuntimeConfig()).ok) {
    return;
  }

  const hadDescription = new Set(await getCatalogEntryIdsWithHistory(db, { organizationId }));
  let remaining = MAX_PER_RUN;

  for (const kind of CATALOG_KINDS) {
    const source = SOURCES[kind];
    const entries = await source.list(organizationId);
    const missing = entries.filter(
      (entry) =>
        !entry.description &&
        entry.aiEligible &&
        entry.documentCount >= MIN_DOCUMENTS &&
        !hadDescription.has(entry.id),
    );

    for (const entry of missing.slice(0, remaining)) {
      remaining -= 1;
      // One entry the model keeps failing on must not block the rest, tonight or any other night.
      const text = await writeFieldDescription({
        organizationId,
        kind,
        id: entry.id,
        name: entry.name,
        details: entry.details,
        siblings: entries.filter((other) => other.id !== entry.id),
      }).catch((error: unknown) => {
        taskLogger.warn({ organizationId, kind, entryId: entry.id, error }, "description failed");
        return "";
      });
      if (!text || (await source.currentDescription(organizationId, entry.id))) {
        continue;
      }

      await source.save(organizationId, entry.id, text);
      await createCatalogDescription(db, {
        organizationId,
        kind,
        entryId: entry.id,
        text,
        author: "ai",
        createdBy: null,
      });
      taskLogger.info({ organizationId, kind, entryId: entry.id }, "wrote a missing description");
    }
  }
}

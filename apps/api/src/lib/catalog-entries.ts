import { db } from "@omnipaper/database/client";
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
import type { CatalogKind } from "@omnipaper/shared/catalog-descriptions";

export type CatalogEntry = {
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

// One way to read and write an entry for each of the four catalog tables.
export const CATALOG_SOURCES: Record<CatalogKind, CatalogSource> = {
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

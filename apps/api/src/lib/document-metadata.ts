import { db } from "@omnipaper/database/client";
import { recordFieldChanges } from "@omnipaper/database/field-changes";
import { supersedeSuggestionsForField } from "@omnipaper/database/queries/ai-suggestions";
import {
  clearDocumentPropertyValue,
  getDocumentPropertyValues,
  setDocumentPropertyValue,
} from "@omnipaper/database/queries/custom-properties";
import { getOrgDocumentType } from "@omnipaper/database/queries/document-types";
import { updateDocument } from "@omnipaper/database/queries/documents";
import { getOrgStoragePath } from "@omnipaper/database/queries/storage-paths";
import {
  addDocumentTag,
  getTagsByDocumentIds,
  removeDocumentTag,
  setDocumentTags,
} from "@omnipaper/database/queries/tags";
import { createDocumentMetadata } from "./document-metadata-core";

export type { DocumentFieldsTarget, MetadataActor } from "./document-metadata-core";

export const {
  updateDocumentFields,
  addDocumentTags,
  removeDocumentTags,
  replaceDocumentTags,
  setDocumentProperty,
  clearDocumentProperty,
} = createDocumentMetadata({
  recordFieldChanges: (input) => recordFieldChanges(db, input),
  supersedeSuggestionsForField: (input) => supersedeSuggestionsForField(db, input),
  updateDocument: (input) => updateDocument(db, input),
  getOrgDocumentType: (params) => getOrgDocumentType(db, params),
  getOrgStoragePath: (params) => getOrgStoragePath(db, params),
  getDocumentTags: (documentId) => getTagsByDocumentIds(db, { documentIds: [documentId] }),
  addDocumentTag: (params) => addDocumentTag(db, params),
  removeDocumentTag: (params) => removeDocumentTag(db, params),
  setDocumentTags: (params) => setDocumentTags(db, params),
  getDocumentPropertyValues: (documentId) => getDocumentPropertyValues(db, { documentId }),
  setDocumentPropertyValue: (params) => setDocumentPropertyValue(db, params),
  clearDocumentPropertyValue: (params) => clearDocumentPropertyValue(db, params),
});

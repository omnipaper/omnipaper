import type { FieldChangeInput, RecordFieldChangesInput } from "@omnipaper/database/field-changes";
import type { SupersedeSuggestionsForFieldInput } from "@omnipaper/database/queries/ai-suggestions";
import type { UpdateDocumentInput } from "@omnipaper/database/queries/documents";
import {
  type CustomPropertyType,
  propertyChangeSnapshot,
  type ValueColumns,
} from "./custom-property-registry";

// Every write to document metadata goes through this module, whoever makes it, so the change
// journal and suggestion bookkeeping cannot drift between the UI, accepted suggestions, AI
// assignment and workflows.
export type MetadataActor =
  | { type: "human"; userId: string | null }
  | { type: "ai"; aiRunId: string; workflowRunId?: string }
  | { type: "workflow"; workflowRunId: string };

type SuggestionField = SupersedeSuggestionsForFieldInput["field"];

type TagRef = { id: string; name: string };

export type DocumentFieldsTarget = {
  id: string;
  title: string;
  documentDate: string | null;
  documentTypeId: string | null;
  storagePathId: string | null;
};

export type DocumentFieldValues = {
  title?: string;
  documentDate?: string | null;
  documentTypeId?: string | null;
  storagePathId?: string | null;
};

type PropertyTarget = {
  documentId: string;
  definition: { id: string; type: CustomPropertyType };
  options: { id: string; label: string }[];
  actor: MetadataActor;
};

// The queries the write layer needs, already bound to a database handle. Injected so the rules
// can be tested without a database.
export type MetadataDeps = {
  recordFieldChanges: (input: RecordFieldChangesInput) => Promise<unknown>;
  supersedeSuggestionsForField: (input: SupersedeSuggestionsForFieldInput) => Promise<unknown>;
  updateDocument: (input: UpdateDocumentInput) => Promise<unknown>;
  getOrgDocumentType: (params: {
    organizationId: string;
    id: string;
  }) => Promise<{ id: string; name: string } | undefined>;
  getOrgStoragePath: (params: {
    organizationId: string;
    id: string;
  }) => Promise<{ id: string; path: string } | undefined>;
  getDocumentTags: (documentId: string) => Promise<TagRef[]>;
  addDocumentTag: (params: { documentId: string; tagId: string }) => Promise<unknown>;
  removeDocumentTag: (params: { documentId: string; tagId: string }) => Promise<unknown>;
  setDocumentTags: (params: { documentId: string; tagIds: string[] }) => Promise<unknown>;
  getDocumentPropertyValues: (
    documentId: string,
  ) => Promise<(ValueColumns & { definitionId: string })[]>;
  setDocumentPropertyValue: (params: {
    documentId: string;
    definitionId: string;
    values: ValueColumns;
  }) => Promise<unknown>;
  clearDocumentPropertyValue: (params: {
    documentId: string;
    definitionId: string;
  }) => Promise<unknown>;
};

export function createDocumentMetadata(deps: MetadataDeps) {
  async function journal(documentId: string, actor: MetadataActor, changes: FieldChangeInput[]) {
    if (changes.length === 0) {
      return;
    }
    switch (actor.type) {
      case "human":
        await deps.recordFieldChanges({
          documentId,
          source: "human",
          createdBy: actor.userId,
          changes,
        });
        return;
      case "ai":
        await deps.recordFieldChanges({
          documentId,
          source: "ai",
          aiRunId: actor.aiRunId,
          workflowRunId: actor.workflowRunId,
          changes,
        });
        return;
      default:
        await deps.recordFieldChanges({
          documentId,
          source: "workflow",
          workflowRunId: actor.workflowRunId,
          changes,
        });
    }
  }

  // A manual edit retires the pending suggestion for that field. `keepSuggestions` is for the
  // accept flow, which resolves the suggestion itself.
  async function retireSuggestions(input: {
    documentId: string;
    actor: MetadataActor;
    field: SuggestionField;
    customPropertyDefinitionId?: string;
    keepSuggestions?: boolean;
  }) {
    if (input.actor.type !== "human" || input.keepSuggestions) {
      return;
    }
    await deps.supersedeSuggestionsForField({
      documentId: input.documentId,
      field: input.field,
      customPropertyDefinitionId: input.customPropertyDefinitionId,
      resolvedBy: input.actor.userId,
    });
  }

  async function updateDocumentFields(input: {
    organizationId: string;
    doc: DocumentFieldsTarget;
    values: DocumentFieldValues;
    actor: MetadataActor;
    keepSuggestions?: boolean;
  }): Promise<
    { ok: true } | { ok: false; code: "invalid_document_type" | "invalid_storage_path" }
  > {
    const { organizationId, doc, values, actor } = input;

    const newType = values.documentTypeId
      ? await deps.getOrgDocumentType({ organizationId, id: values.documentTypeId })
      : null;
    if (values.documentTypeId && !newType) {
      return { ok: false, code: "invalid_document_type" };
    }
    const newPath = values.storagePathId
      ? await deps.getOrgStoragePath({ organizationId, id: values.storagePathId })
      : null;
    if (values.storagePathId && !newPath) {
      return { ok: false, code: "invalid_storage_path" };
    }

    const changes: FieldChangeInput[] = [];
    const fields: SuggestionField[] = [];
    if (values.title !== undefined) {
      fields.push("title");
      changes.push({
        field: "title",
        oldValue: { value: doc.title },
        newValue: { value: values.title.trim() },
      });
    }
    if (values.documentDate !== undefined) {
      fields.push("documentDate");
      changes.push({
        field: "documentDate",
        oldValue: doc.documentDate ? { value: doc.documentDate } : null,
        newValue: values.documentDate ? { value: values.documentDate } : null,
      });
    }
    if (values.documentTypeId !== undefined) {
      fields.push("documentType");
      const prevType = doc.documentTypeId
        ? await deps.getOrgDocumentType({ organizationId, id: doc.documentTypeId })
        : null;
      changes.push({
        field: "documentType",
        oldValue: prevType ? { id: prevType.id, name: prevType.name } : null,
        newValue: newType ? { id: newType.id, name: newType.name } : null,
      });
    }
    if (values.storagePathId !== undefined) {
      fields.push("storagePath");
      const prevPath = doc.storagePathId
        ? await deps.getOrgStoragePath({ organizationId, id: doc.storagePathId })
        : null;
      changes.push({
        field: "storagePath",
        oldValue: prevPath ? { id: prevPath.id, name: prevPath.path } : null,
        newValue: newPath ? { id: newPath.id, name: newPath.path } : null,
      });
    }

    await deps.updateDocument({ organizationId, id: doc.id, ...values });
    await journal(doc.id, actor, changes);
    for (const field of fields) {
      await retireSuggestions({
        documentId: doc.id,
        actor,
        field,
        keepSuggestions: input.keepSuggestions,
      });
    }
    return { ok: true };
  }

  async function addDocumentTags(input: {
    documentId: string;
    tags: TagRef[];
    actor: MetadataActor;
  }): Promise<void> {
    const { documentId, tags, actor } = input;
    if (tags.length === 0) {
      return;
    }
    const current = new Set((await deps.getDocumentTags(documentId)).map((t) => t.id));
    const changes: FieldChangeInput[] = [];
    for (const tag of tags) {
      await deps.addDocumentTag({ documentId, tagId: tag.id });
      if (!current.has(tag.id)) {
        current.add(tag.id);
        changes.push({ field: "tags", newValue: { id: tag.id, name: tag.name } });
      }
    }
    await journal(documentId, actor, changes);
  }

  async function removeDocumentTags(input: {
    documentId: string;
    tagIds: string[];
    actor: MetadataActor;
  }): Promise<void> {
    const { documentId, tagIds, actor } = input;
    const current = await deps.getDocumentTags(documentId);
    const changes: FieldChangeInput[] = [];
    for (const tagId of tagIds) {
      const attached = current.find((t) => t.id === tagId);
      await deps.removeDocumentTag({ documentId, tagId });
      if (attached) {
        changes.push({ field: "tags", oldValue: { id: attached.id, name: attached.name } });
      }
    }
    await journal(documentId, actor, changes);
  }

  // Sets the document's tags to exactly `tags`.
  async function replaceDocumentTags(input: {
    documentId: string;
    tags: TagRef[];
    actor: MetadataActor;
  }): Promise<void> {
    const { documentId, tags, actor } = input;
    const before = await deps.getDocumentTags(documentId);
    const beforeIds = new Set(before.map((t) => t.id));
    const wantedIds = new Set(tags.map((t) => t.id));

    await deps.setDocumentTags({ documentId, tagIds: [...wantedIds] });

    const added = tags.filter((t) => !beforeIds.has(t.id));
    const removed = before.filter((t) => !wantedIds.has(t.id));
    await journal(documentId, actor, [
      ...added.map((t): FieldChangeInput => ({
        field: "tags",
        newValue: { id: t.id, name: t.name },
      })),
      ...removed.map((t): FieldChangeInput => ({
        field: "tags",
        oldValue: { id: t.id, name: t.name },
      })),
    ]);
    await retireSuggestions({ documentId, actor, field: "tags" });
  }

  async function setDocumentProperty(
    input: PropertyTarget & { columns: ValueColumns; keepSuggestions?: boolean },
  ): Promise<void> {
    const { documentId, definition, options, columns, actor } = input;
    const prevRow = (await deps.getDocumentPropertyValues(documentId)).find(
      (row) => row.definitionId === definition.id,
    );
    await deps.setDocumentPropertyValue({
      documentId,
      definitionId: definition.id,
      values: columns,
    });
    await journal(documentId, actor, [
      {
        field: "customProperty",
        customPropertyDefinitionId: definition.id,
        oldValue: propertyChangeSnapshot(definition.type, options, prevRow),
        newValue: propertyChangeSnapshot(definition.type, options, columns),
      },
    ]);
    await retireSuggestions({
      documentId,
      actor,
      field: "customProperty",
      customPropertyDefinitionId: definition.id,
      keepSuggestions: input.keepSuggestions,
    });
  }

  async function clearDocumentProperty(input: PropertyTarget): Promise<void> {
    const { documentId, definition, options, actor } = input;
    const prevRow = (await deps.getDocumentPropertyValues(documentId)).find(
      (row) => row.definitionId === definition.id,
    );
    await deps.clearDocumentPropertyValue({ documentId, definitionId: definition.id });
    if (prevRow) {
      await journal(documentId, actor, [
        {
          field: "customProperty",
          customPropertyDefinitionId: definition.id,
          oldValue: propertyChangeSnapshot(definition.type, options, prevRow),
          newValue: null,
        },
      ]);
    }
  }

  return {
    updateDocumentFields,
    addDocumentTags,
    removeDocumentTags,
    replaceDocumentTags,
    setDocumentProperty,
    clearDocumentProperty,
  };
}

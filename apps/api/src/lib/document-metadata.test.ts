import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { RecordFieldChangesInput } from "@omnipaper/database/field-changes";
import type { SupersedeSuggestionsForFieldInput } from "@omnipaper/database/queries/ai-suggestions";
import type { UpdateDocumentInput } from "@omnipaper/database/queries/documents";
import type { ValueColumns } from "./custom-property-registry";
import { createDocumentMetadata } from "./document-metadata-core";

let attachedTags: { id: string; name: string }[] = [];
let propertyRows: (ValueColumns & { definitionId: string })[] = [];

const recordFieldChanges = mock((_input: RecordFieldChangesInput) => Promise.resolve());
const supersedeSuggestionsForField = mock((_input: SupersedeSuggestionsForFieldInput) =>
  Promise.resolve(),
);
const updateDocument = mock((_input: UpdateDocumentInput) => Promise.resolve());
const addDocumentTag = mock((_params: { documentId: string; tagId: string }) => Promise.resolve());
const removeDocumentTag = mock((_params: { documentId: string; tagId: string }) =>
  Promise.resolve(),
);
const setDocumentTags = mock((_params: { documentId: string; tagIds: string[] }) =>
  Promise.resolve(),
);
const setDocumentPropertyValue = mock((_params: { definitionId: string }) => Promise.resolve());
const clearDocumentPropertyValue = mock((_params: { definitionId: string }) => Promise.resolve());

const metadata = createDocumentMetadata({
  recordFieldChanges,
  supersedeSuggestionsForField,
  updateDocument,
  getOrgDocumentType: (params) =>
    Promise.resolve(params.id === "dtype_missing" ? undefined : { id: params.id, name: params.id }),
  getOrgStoragePath: (params) => Promise.resolve({ id: params.id, path: `/${params.id}` }),
  getDocumentTags: () => Promise.resolve(attachedTags),
  addDocumentTag,
  removeDocumentTag,
  setDocumentTags,
  getDocumentPropertyValues: () => Promise.resolve(propertyRows),
  setDocumentPropertyValue,
  clearDocumentPropertyValue,
});

beforeEach(() => {
  attachedTags = [];
  propertyRows = [];
  for (const fn of [
    recordFieldChanges,
    supersedeSuggestionsForField,
    updateDocument,
    addDocumentTag,
    removeDocumentTag,
    setDocumentTags,
    setDocumentPropertyValue,
    clearDocumentPropertyValue,
  ]) {
    fn.mockClear();
  }
});

const doc = {
  id: "doc_1",
  title: "Scan 001",
  documentDate: null,
  documentTypeId: "dtype_old",
  storagePathId: null,
};
const human = { type: "human", userId: "user_1" } as const;
const ai = { type: "ai", aiRunId: "air_1", workflowRunId: "wfr_1" } as const;
const workflow = { type: "workflow", workflowRunId: "wfr_1" } as const;
const textProperty = { id: "cpd_1", type: "text" } as const;

function journaled(): unknown {
  return recordFieldChanges.mock.calls[0]?.[0];
}

describe("updateDocumentFields", () => {
  it("writes, journals as human and retires the suggestion of each edited field", async () => {
    const result = await metadata.updateDocumentFields({
      organizationId: "org_1",
      doc,
      values: { documentTypeId: "dtype_new", title: " Invoice " },
      actor: human,
    });

    expect(result).toEqual({ ok: true });
    expect(updateDocument.mock.calls[0]?.[0]).toMatchObject({
      id: "doc_1",
      documentTypeId: "dtype_new",
    });
    expect(journaled()).toMatchObject({
      documentId: "doc_1",
      source: "human",
      createdBy: "user_1",
      changes: [
        { field: "title", oldValue: { value: "Scan 001" }, newValue: { value: "Invoice" } },
        {
          field: "documentType",
          oldValue: { id: "dtype_old", name: "dtype_old" },
          newValue: { id: "dtype_new", name: "dtype_new" },
        },
      ],
    });
    const retired = supersedeSuggestionsForField.mock.calls.map((call) => call[0].field);
    expect(retired).toEqual(["title", "documentType"]);
  });

  it("keeps suggestions when the caller resolves them itself", async () => {
    await metadata.updateDocumentFields({
      organizationId: "org_1",
      doc,
      values: { documentTypeId: "dtype_new" },
      actor: human,
      keepSuggestions: true,
    });
    expect(supersedeSuggestionsForField).not.toHaveBeenCalled();
  });

  it("attributes an AI write to its run and leaves suggestions alone", async () => {
    await metadata.updateDocumentFields({
      organizationId: "org_1",
      doc,
      values: { documentDate: "2026-12-01" },
      actor: ai,
    });
    expect(journaled()).toMatchObject({ source: "ai", aiRunId: "air_1", workflowRunId: "wfr_1" });
    expect(supersedeSuggestionsForField).not.toHaveBeenCalled();
  });

  it("rejects a document type from another organization without writing", async () => {
    const result = await metadata.updateDocumentFields({
      organizationId: "org_1",
      doc,
      values: { documentTypeId: "dtype_missing" },
      actor: human,
    });
    expect(result).toEqual({ ok: false, code: "invalid_document_type" });
    expect(updateDocument).not.toHaveBeenCalled();
    expect(recordFieldChanges).not.toHaveBeenCalled();
  });
});

describe("tags", () => {
  it("journals only tags that were not attached yet", async () => {
    attachedTags = [{ id: "tag_a", name: "a" }];
    await metadata.addDocumentTags({
      documentId: "doc_1",
      tags: [
        { id: "tag_a", name: "a" },
        { id: "tag_b", name: "b" },
      ],
      actor: workflow,
    });
    expect(addDocumentTag).toHaveBeenCalledTimes(2);
    expect(journaled()).toMatchObject({
      source: "workflow",
      workflowRunId: "wfr_1",
      changes: [{ field: "tags", newValue: { id: "tag_b", name: "b" } }],
    });
  });

  it("does not journal the removal of a tag that was not attached", async () => {
    await metadata.removeDocumentTags({ documentId: "doc_1", tagIds: ["tag_a"], actor: workflow });
    expect(removeDocumentTag).toHaveBeenCalledTimes(1);
    expect(recordFieldChanges).not.toHaveBeenCalled();
  });

  it("replacing the set journals additions and removals and retires the suggestion", async () => {
    attachedTags = [{ id: "tag_a", name: "a" }];
    await metadata.replaceDocumentTags({
      documentId: "doc_1",
      tags: [{ id: "tag_b", name: "b" }],
      actor: human,
    });
    expect(setDocumentTags.mock.calls[0]?.[0]).toEqual({ documentId: "doc_1", tagIds: ["tag_b"] });
    expect(journaled()).toMatchObject({
      source: "human",
      changes: [
        { field: "tags", newValue: { id: "tag_b", name: "b" } },
        { field: "tags", oldValue: { id: "tag_a", name: "a" } },
      ],
    });
    expect(supersedeSuggestionsForField.mock.calls[0]?.[0]).toMatchObject({ field: "tags" });
  });
});

describe("custom properties", () => {
  const columns = {
    valueText: "500",
    valueNumber: null,
    valueDate: null,
    valueBool: null,
    selectOptionId: null,
  };

  it("a manual value is journaled and retires that property's suggestion", async () => {
    await metadata.setDocumentProperty({
      documentId: "doc_1",
      definition: textProperty,
      options: [],
      columns,
      actor: human,
    });
    expect(journaled()).toMatchObject({
      changes: [
        {
          field: "customProperty",
          customPropertyDefinitionId: "cpd_1",
          oldValue: null,
          newValue: { value: "500" },
        },
      ],
    });
    expect(supersedeSuggestionsForField.mock.calls[0]?.[0]).toMatchObject({
      field: "customProperty",
      customPropertyDefinitionId: "cpd_1",
    });
  });

  it("clearing an empty property writes no journal row", async () => {
    await metadata.clearDocumentProperty({
      documentId: "doc_1",
      definition: textProperty,
      options: [],
      actor: human,
    });
    expect(clearDocumentPropertyValue).toHaveBeenCalledTimes(1);
    expect(recordFieldChanges).not.toHaveBeenCalled();
  });
});

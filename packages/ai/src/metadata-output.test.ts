import { describe, expect, test } from "bun:test";
import { metadataSchema, normalizeMetadata } from "./metadata-output";
import type { ClassifyInput } from "./types";

const input: ClassifyInput = {
  provider: "openai",
  model: "test-model",
  apiKey: "test-key",
  fields: {
    documentType: { mode: "apply" },
    tags: { mode: "apply", allowNew: false },
    customFields: [{ definitionId: "status", mode: "apply" }],
  },
  candidates: {
    documentTypes: [{ name: "Invoice", description: null }],
    storagePaths: [],
    tags: [{ name: "invoice" }],
    customFields: [
      { name: "Status", type: "select", description: null, options: ["paid"], allowNew: false },
    ],
  },
  reservedTagNames: ["private"],
  ocrText: "",
};

describe("metadataSchema", () => {
  test("accepts only names from the catalog", () => {
    const schema = metadataSchema(input);
    const answer = { documentType: "Invoice", tags: ["invoice"], customFields: [] };
    expect(schema.safeParse(answer).success).toBe(true);
    expect(schema.safeParse({ ...answer, documentType: "Receipt" }).success).toBe(false);
    expect(schema.safeParse({ ...answer, tags: ["made-up"] }).success).toBe(false);
  });

  test("accepts any tag name when new tags are allowed", () => {
    const schema = metadataSchema({
      ...input,
      fields: { tags: { mode: "apply", allowNew: true } },
    });
    expect(schema.safeParse({ tags: ["made-up"] }).success).toBe(true);
  });

  test("leaves out a field that has nothing to pick from", () => {
    const schema = metadataSchema({
      ...input,
      candidates: { ...input.candidates, documentTypes: [], tags: [] },
    });
    expect(Object.keys(schema.shape)).toEqual(["customFields"]);
  });
});

describe("normalizeMetadata", () => {
  test("drops reserved, repeated and blank tags", () => {
    const result = normalizeMetadata(input, { tags: ["invoice", " Invoice ", "private", " "] });
    expect(result.tags).toEqual(["invoice"]);
  });

  test("drops a select value that is not one of the options", () => {
    const result = normalizeMetadata(input, {
      customFields: [
        { field: "Status", value: "overdue" },
        { field: "Status", value: "paid" },
        { field: "Unknown", value: "x" },
      ],
    });
    expect(result.customFields).toEqual([{ field: "Status", value: "paid" }]);
  });

  test("fills every requested field when the model returned nothing", () => {
    expect(normalizeMetadata(input, {})).toEqual({
      documentType: null,
      tags: [],
      customFields: [],
    });
  });
});

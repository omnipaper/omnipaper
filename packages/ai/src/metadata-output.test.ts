import { describe, expect, test } from "bun:test";
import { metadataOutput, normalizeMetadata } from "./metadata-output";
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
    tags: [{ name: "invoice", description: null }],
    customFields: [
      { name: "Status", type: "select", description: null, options: ["paid"], allowNew: false },
    ],
  },
  reservedTagNames: ["private"],
  ocrText: "",
};

async function validate(target: ClassifyInput, answer: unknown) {
  const result = await metadataOutput(target).schema.validate?.(answer);
  return result?.success ? result.value : null;
}

describe("metadataOutput", () => {
  const answer = { documentType: "Invoice", tags: ["invoice"], customFields: [] };

  test("accepts only names from the catalog", async () => {
    expect(await validate(input, answer)).toEqual(answer);
    expect(await validate(input, { ...answer, documentType: "Receipt" })).toBeNull();
    expect(await validate(input, { ...answer, tags: ["made-up"] })).toBeNull();
  });

  test("restores the catalog spelling when only the capitalization differs", async () => {
    const sloppy = {
      documentType: "INVOICE",
      tags: ["Invoice"],
      customFields: [{ field: "status", value: "Paid" }],
    };
    expect(await validate(input, sloppy)).toEqual({
      documentType: "Invoice",
      tags: ["invoice"],
      customFields: [{ field: "Status", value: "paid" }],
    });
  });

  test("accepts any tag name when new tags are allowed", async () => {
    const open = { ...input, fields: { tags: { mode: "apply" as const, allowNew: true } } };
    expect(await validate(open, { tags: ["made-up"] })).toEqual({ tags: ["made-up"] });
  });

  test("describes every field in the JSON schema sent to the provider", () => {
    const properties = metadataOutput({
      ...input,
      fields: { ...input.fields, documentDate: { mode: "apply" }, title: { mode: "apply" } },
    }).definition.properties as Record<string, { description?: string }>;
    for (const [name, property] of Object.entries(properties)) {
      expect({ name, description: property.description }).toEqual({
        name,
        description: expect.any(String),
      });
    }
    expect(properties.documentDate?.description).toContain("not the due date");
  });

  test("asks for a new path built like the existing ones", () => {
    const properties = metadataOutput({
      ...input,
      fields: { storagePath: { mode: "apply", allowNew: true } },
      candidates: { ...input.candidates, storagePaths: [{ path: "/2026/12", description: null }] },
    }).definition.properties as Record<string, { description?: string }>;
    expect(properties.storagePath?.description).toContain("built the same way as the listed ones");
  });

  test("leaves out a field that has nothing to pick from", () => {
    const output = metadataOutput({
      ...input,
      candidates: { ...input.candidates, documentTypes: [], tags: [] },
    });
    expect(output.fields).toEqual(["customFields"]);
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

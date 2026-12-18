import { describe, expect, test } from "bun:test";
import type { ClassifyInput } from "../types";
import { submitDocumentMetadataTool } from "./submit-document-metadata";

const input: ClassifyInput = {
  provider: "openai",
  model: "test-model",
  apiKey: "test-key",
  fields: { tags: { mode: "apply", allowNew: false } },
  candidates: {
    documentTypes: [],
    storagePaths: [],
    tags: [{ name: "invoice" }],
    customFields: [],
  },
  reservedTagNames: ["private"],
  ocrText: "",
};

async function submit(
  tool: ReturnType<typeof submitDocumentMetadataTool>,
  tags: string[],
): Promise<unknown> {
  if (!tool.tool.execute) {
    throw new Error("tool has no execute");
  }
  return tool.tool.execute({ tags }, { toolCallId: "call_1", messages: [], context: {} });
}

describe("submitDocumentMetadataTool outcome", () => {
  test("nothing submitted", () => {
    const tool = submitDocumentMetadataTool(input);
    expect(tool.getOutcome()).toBe("none");
    expect(tool.isDone()).toBe(false);
  });

  test("a valid submission is captured", async () => {
    const tool = submitDocumentMetadataTool(input);
    expect(await submit(tool, ["invoice"])).toEqual({ ok: true });
    expect(tool.getOutcome()).toBe("submitted");
    expect(tool.getResult()).toEqual({ tags: ["invoice"] });
  });

  test("a rejected submission keeps only its valid parts", async () => {
    const tool = submitDocumentMetadataTool(input);
    expect(await submit(tool, ["invoice", "private"])).toMatchObject({ ok: false });
    expect(tool.getOutcome()).toBe("rejected");
    expect(tool.getResult()).toEqual({ tags: ["invoice"] });
  });

  test("a later valid submission replaces a rejected one", async () => {
    const tool = submitDocumentMetadataTool(input);
    await submit(tool, ["private"]);
    await submit(tool, ["invoice"]);
    expect(tool.getOutcome()).toBe("submitted");
  });
});

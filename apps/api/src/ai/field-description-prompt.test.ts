import { describe, expect, test } from "bun:test";
import { buildFieldDescriptionPrompt, cleanFieldDescription } from "./field-description-prompt";

const siblings = [
  { name: "Invoice", description: "Bills from suppliers." },
  { name: "Contract", description: null },
];

describe("buildFieldDescriptionPrompt", () => {
  test("always demands a general rule without specific names", () => {
    const { instructions } = buildFieldDescriptionPrompt({ kind: "tag", name: "infra", siblings });
    expect(instructions).toContain("State the general rule");
    expect(instructions).toContain("Never name specific companies");
  });

  test("with no draft it writes from scratch in the language of the name", () => {
    const { instructions, prompt } = buildFieldDescriptionPrompt({
      kind: "tag",
      name: "faktury",
      siblings: [],
    });
    expect(instructions).toContain("Write the description");
    expect(instructions).toContain("language of the name");
    expect(instructions).toContain("write in English");
    expect(prompt).toBe("Name: faktury");
  });

  test("with a draft it rewrites in the draft's language", () => {
    const { instructions, prompt } = buildFieldDescriptionPrompt({
      kind: "documentType",
      name: "Invoice",
      description: "  bills  ",
      siblings: [],
    });
    expect(instructions).toContain("Rewrite the user's draft");
    expect(instructions).toContain("same language as the draft");
    expect(prompt).toContain("Draft description: bills");
  });

  test("lists siblings but not the entry itself", () => {
    const { prompt } = buildFieldDescriptionPrompt({ kind: "tag", name: "invoice", siblings });
    expect(prompt).not.toContain("- Invoice:");
    expect(prompt).toContain("- Contract: (no description)");
  });

  test("examples are passed as evidence only", () => {
    const { instructions, prompt } = buildFieldDescriptionPrompt({
      kind: "tag",
      name: "infra",
      siblings: [],
      examples: [{ title: "Cloudflare 11/2026", excerpt: "Invoice\n\nCloudflare,   Inc." }],
    });
    expect(instructions).toContain("Use them only to infer the general rule");
    expect(prompt).toContain("- Cloudflare 11/2026: Invoice Cloudflare, Inc.");
  });

  test("without examples the examples instruction is left out", () => {
    const { instructions } = buildFieldDescriptionPrompt({ kind: "tag", name: "infra", siblings });
    expect(instructions).not.toContain("Example documents");
  });

  test("details such as a value type are included", () => {
    const { prompt } = buildFieldDescriptionPrompt({
      kind: "customProperty",
      name: "Amount",
      details: "Value type: number",
      siblings: [],
    });
    expect(prompt).toContain("Value type: number");
  });
});

describe("cleanFieldDescription", () => {
  test("strips wrapping quotes and whitespace", () => {
    expect(cleanFieldDescription(" „Faktury od dostawców.” ")).toBe("Faktury od dostawców.");
  });

  test("caps the length at what the description fields accept", () => {
    expect(cleanFieldDescription("x".repeat(600))).toHaveLength(500);
  });
});

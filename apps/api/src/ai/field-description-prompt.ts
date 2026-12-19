// The catalog entries whose descriptions guide the classifier. The label is what the prompt calls
// the entry so the text stays in the right register.
const KIND_LABELS = {
  tag: "tag",
  documentType: "document type",
  storagePath: "storage path",
  customProperty: "custom property",
} as const;

export type FieldKind = keyof typeof KIND_LABELS;

export type FieldSibling = { name: string; description: string | null };

export type FieldExample = { title: string; excerpt: string };

// Enough for the model to pick up the house style without blowing up the prompt on big orgs.
const MAX_SIBLINGS = 60;
const MAX_DESCRIPTION_CHARS = 500;

export function buildFieldDescriptionPrompt(input: {
  kind: FieldKind;
  name: string;
  description?: string;
  // Extra facts about the entry, e.g. a custom property's value type.
  details?: string;
  siblings: FieldSibling[];
  examples?: FieldExample[];
}): { instructions: string; prompt: string } {
  const label = KIND_LABELS[input.kind];
  const draft = input.description?.trim();
  const examples = input.examples ?? [];
  const siblings = input.siblings
    .filter((s) => s.name.trim().toLowerCase() !== input.name.trim().toLowerCase())
    .slice(0, MAX_SIBLINGS);

  const instructions = [
    `You write ${label} descriptions used by an AI that auto-classifies documents.`,
    `A ${label} description tells the classifier when "${input.name}" applies to a document.`,
    draft
      ? "Rewrite the user's draft so it is clear and specific about when this applies."
      : "Write the description, saying when this applies.",
    // A description that lists today's vendors stops matching the day a new one shows up.
    "State the general rule: the kind of document, subject or purpose. Never name specific companies, brands, people, places, amounts, dates or document numbers, even if every example shares one.",
    examples.length > 0
      ? "Example documents that currently carry it are listed below. Use them only to infer the general rule; do not quote or enumerate what is in them."
      : "",
    siblings.length > 0
      ? `The other ${label}s of this organization are listed below. Match their tone and length, and make clear how "${input.name}" differs from them so the classifier can tell them apart.`
      : `Make clear how "${input.name}" differs from similar ${label}s.`,
    "Keep it to one or two sentences.",
    draft
      ? "Write in the same language as the draft."
      : "Write in the language of the name. If the name does not show its language, write in English.",
    "Return only the description: no quotes, no preamble, no trailing notes.",
  ]
    .filter(Boolean)
    .join(" ");

  const lines = [`Name: ${input.name}`];
  if (input.details) {
    lines.push(input.details);
  }
  if (draft) {
    lines.push(`Draft description: ${draft}`);
  }
  if (siblings.length > 0) {
    lines.push("", `Other ${label}s:`);
    for (const s of siblings) {
      lines.push(`- ${s.name}: ${s.description?.trim() || "(no description)"}`);
    }
  }
  if (examples.length > 0) {
    lines.push("", "Example documents:");
    for (const example of examples) {
      lines.push(`- ${example.title}: ${example.excerpt.replace(/\s+/g, " ").trim()}`);
    }
  }

  return { instructions, prompt: lines.join("\n") };
}

// Models sometimes wrap the answer in quotes despite the instruction.
export function cleanFieldDescription(text: string): string {
  return text
    .trim()
    .replace(/^["'„“”]+|["'„“”]+$/g, "")
    .trim()
    .slice(0, MAX_DESCRIPTION_CHARS);
}

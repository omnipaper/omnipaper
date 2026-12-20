import { classifyDocument } from "@omnipaper/ai/classify";
import type { AiModelProvider } from "@omnipaper/shared/ai-models";
import { z } from "zod";
import type { Answer } from "./scoring";

const FIELDS = {
  documentType: { mode: "apply" },
  storagePath: { mode: "apply", allowNew: false },
  tags: { mode: "apply", allowNew: false },
  documentDate: { mode: "apply" },
} as const;

const description = z.string().nullable();

// A hand-written item may give just the name; an uploaded one carries the description too.
const inputSchema = z.object({
  documentText: z.string(),
  catalog: z.object({
    documentTypes: z.array(
      z.union([
        z.string().transform((name) => ({ name, description: null })),
        z.object({ name: z.string(), description }),
      ]),
    ),
    storagePaths: z.array(
      z.union([
        z.string().transform((path) => ({ path, description: null })),
        z.object({ path: z.string(), description }),
      ]),
    ),
    tags: z.array(
      z.union([
        z.string().transform((name) => ({ name, description: null })),
        z.object({ name: z.string(), description }),
      ]),
    ),
    reservedTagNames: z.array(z.string()).default([]),
  }),
});

const field = z.string().nullable().optional();

export const expectedOutputSchema = z.object({
  documentType: field,
  storagePath: field,
  documentDate: field,
  tags: z.array(z.string()).optional(),
});

type Model = { provider: AiModelProvider; model: string; apiKey: string };

// Runs the same classifier the app runs, on one dataset item.
export async function classifyItem(rawInput: unknown, model: Model): Promise<Answer> {
  const { documentText, catalog } = inputSchema.parse(rawInput);
  const { result } = await classifyDocument({
    ...model,
    fields: FIELDS,
    ocrText: documentText,
    reservedTagNames: catalog.reservedTagNames,
    candidates: {
      documentTypes: catalog.documentTypes,
      storagePaths: catalog.storagePaths,
      tags: catalog.tags,
      customFields: [],
    },
  });

  return {
    documentType: result.documentType ?? null,
    storagePath: result.storagePath ?? null,
    documentDate: result.documentDate ?? null,
    tags: result.tags ?? [],
  };
}

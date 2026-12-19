import { classifyDocument } from "@omnipaper/ai/classify";
import { buildClassifyCatalog } from "@omnipaper/ai/classify-catalog";
import type { AiModelProvider } from "@omnipaper/shared/ai-models";
import { z } from "zod";
import type { Answer } from "./scoring";

const FIELDS = {
  documentType: { mode: "apply" },
  storagePath: { mode: "apply", allowNew: false },
  tags: { mode: "apply", allowNew: false },
  documentDate: { mode: "apply" },
} as const;

const inputSchema = z.object({
  documentText: z.string(),
  catalog: z.object({
    documentTypes: z.array(z.string()),
    storagePaths: z.array(z.string()),
    tags: z.array(z.string()),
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
    ...buildClassifyCatalog({
      types: catalog.documentTypes.map((name) => ({ name, description: null, aiEligible: true })),
      paths: catalog.storagePaths.map((path) => ({ path, description: null, aiEligible: true })),
      tags: catalog.tags.map((name) => ({ name, aiEligible: true })),
    }),
  });

  return {
    documentType: result.documentType ?? null,
    storagePath: result.storagePath ?? null,
    documentDate: result.documentDate ?? null,
    tags: result.tags ?? [],
  };
}

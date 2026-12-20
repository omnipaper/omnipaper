import { resolveModel } from "@omnipaper/ai/model";
import { db } from "@omnipaper/database/client";
import {
  getCatalogExampleDocuments,
  getCustomPropertyExampleValues,
} from "@omnipaper/database/queries/catalog-examples";
import { getAiRuntimeConfig } from "@omnipaper/settings/ai-settings";
import { generateText } from "ai";
import { z } from "zod";
import { errors } from "../errors";
import { withAiRun } from "./ai-run";
import {
  buildFieldDescriptionPrompt,
  cleanFieldDescription,
  type FieldKind,
  type FieldSibling,
} from "./field-description-prompt";

// Shared body of every `/describe` route. `id` is the entry being edited: it is left out of the
// siblings and its documents serve as examples. `description` is an optional draft to rewrite.
export const describeFieldSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(500).optional(),
});

const TIMEOUT_MS = 30_000;
const MAX_EXAMPLES = 8;

export async function writeFieldDescription(input: {
  organizationId: string;
  kind: FieldKind;
  id?: string;
  name: string;
  description?: string;
  details?: string;
  siblings: FieldSibling[];
}): Promise<string> {
  const runtime = await getAiRuntimeConfig();
  if (!runtime.ok) {
    throw errors.conflict("ai_not_configured", runtime.detail);
  }
  const { config } = runtime;

  // A custom property is shown its own values; the documents around them say little about it.
  const values =
    input.id && input.kind === "customProperty"
      ? await getCustomPropertyExampleValues(db, { definitionId: input.id, limit: MAX_EXAMPLES })
      : [];
  const details =
    values.length > 0
      ? [input.details, `Example values: ${values.join("; ")}`].filter(Boolean).join("\n")
      : input.details;
  const examples =
    input.id && input.kind !== "customProperty"
      ? await getCatalogExampleDocuments(db, {
          organizationId: input.organizationId,
          kind: input.kind,
          id: input.id,
          limit: MAX_EXAMPLES,
        })
      : [];

  const { instructions, prompt } = buildFieldDescriptionPrompt({
    ...input,
    details,
    examples,
  });
  const { value } = await withAiRun(
    { organizationId: input.organizationId, feature: "field-description", config },
    async () => {
      const generated = await generateText({
        model: resolveModel(config.provider, config.model, config.apiKey),
        instructions,
        prompt,
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        telemetry: { functionId: "field-description" },
      });
      const text = cleanFieldDescription(generated.text);
      return {
        value: text,
        status: text ? ("succeeded" as const) : ("no_result" as const),
        result: { kind: input.kind, name: input.name, text },
        usage: {
          inputTokens: generated.usage.inputTokens ?? null,
          outputTokens: generated.usage.outputTokens ?? null,
        },
        steps: generated.steps.length,
      };
    },
  );

  return value;
}

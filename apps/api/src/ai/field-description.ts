import { resolveModel } from "@omnipaper/ai/model";
import { db } from "@omnipaper/database/client";
import {
  getCatalogExampleDocuments,
  getCustomPropertyExampleValues,
} from "@omnipaper/database/queries/catalog-examples";
import { getAiRuntimeConfig } from "@omnipaper/settings/ai-settings";
import { generateText, Output } from "ai";
import { z } from "zod";
import { errors } from "../errors";
import { withAiRun } from "./ai-run";
import {
  buildDescriptionReviewPrompt,
  buildFieldDescriptionPrompt,
  cleanFieldDescription,
  type DescriptionReview,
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

type DescribedField = {
  organizationId: string;
  kind: FieldKind;
  id?: string;
  name: string;
  description?: string;
  details?: string;
  siblings: FieldSibling[];
};

// What the model is shown about an entry: for a custom property its own values, because the
// documents around them say little about it; for the rest, documents filed under the entry.
async function gatherFieldEvidence(input: DescribedField) {
  const runtime = await getAiRuntimeConfig();
  if (!runtime.ok) {
    throw errors.conflict("ai_not_configured", runtime.detail);
  }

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

  return { config: runtime.config, field: { ...input, details, examples } };
}

export async function writeFieldDescription(input: DescribedField): Promise<string> {
  const { config, field } = await gatherFieldEvidence(input);
  const { instructions, prompt } = buildFieldDescriptionPrompt(field);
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

const reviewSchema = z.object({ keep: z.boolean(), description: z.string().nullable() });

// Checks a description against the documents the entry has now. Returns the rewrite, or null
// when the description should stay.
export async function reviewFieldDescription(
  input: DescribedField,
  review: DescriptionReview,
): Promise<string | null> {
  const { config, field } = await gatherFieldEvidence(input);
  const { instructions, prompt } = buildDescriptionReviewPrompt(field, review);
  const { value } = await withAiRun(
    { organizationId: input.organizationId, feature: "field-description-review", config },
    async () => {
      const generated = await generateText({
        model: resolveModel(config.provider, config.model, config.apiKey),
        output: Output.object({ schema: reviewSchema }),
        instructions,
        prompt,
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        telemetry: { functionId: "field-description-review" },
      });
      const text = generated.output.keep
        ? ""
        : cleanFieldDescription(generated.output.description ?? "");
      const rewrite = text && text !== review.current ? text : null;
      return {
        value: rewrite,
        status: "succeeded" as const,
        result: { kind: input.kind, name: input.name, rewrite },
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

import { parseArgs } from "node:util";
import { LangfuseClient } from "@langfuse/client";
import { AI_MODEL_PROVIDERS } from "@omnipaper/shared/ai-models";
import { startTracing } from "@omnipaper/tracing/start";
import { z } from "zod";
import { scoreAnswer } from "./scoring";
import { classifyItem, expectedOutputSchema } from "./task";

const API_KEY_VARIABLES = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  mistral: "MISTRAL_API_KEY",
} as const;

const { values } = parseArgs({
  options: {
    dataset: { type: "string" },
    provider: { type: "string" },
    model: { type: "string" },
  },
});
const { dataset, provider, model } = z
  .object({ dataset: z.string(), provider: z.enum(AI_MODEL_PROVIDERS), model: z.string() })
  .parse(values);
const env = z
  .object({
    LANGFUSE_PUBLIC_KEY: z.string(),
    LANGFUSE_SECRET_KEY: z.string(),
    LANGFUSE_BASE_URL: z.string().optional(),
  })
  .parse(process.env);
const apiKeyVariable = API_KEY_VARIABLES[provider];
const apiKey = z.string(`${apiKeyVariable} is not set`).parse(process.env[apiKeyVariable]);

const langfuse = {
  publicKey: env.LANGFUSE_PUBLIC_KEY,
  secretKey: env.LANGFUSE_SECRET_KEY,
  baseUrl: env.LANGFUSE_BASE_URL,
};
const tracing = startTracing({ ...langfuse, environment: "eval" });
const client = new LangfuseClient(langfuse);

const { items, runExperiment } = await client.dataset.get(dataset);
const result = await runExperiment({
  name: dataset,
  runName: `${provider}/${model} ${new Date().toISOString()}`,
  metadata: { provider, model },
  maxConcurrency: 3,
  task: (item) => classifyItem(item.input, { provider, model, apiKey }),
  evaluators: [
    async ({ output, expectedOutput }) =>
      scoreAnswer(expectedOutputSchema.parse(expectedOutput), output),
  ],
});

console.log(await result.format());

// Scores and traces are sent in the background; exiting first would drop them.
await client.shutdown();
await tracing.shutdown();
process.exit(result.itemResults.length === items.length ? 0 : 1);

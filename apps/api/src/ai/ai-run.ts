import { db } from "@omnipaper/database/client";
import { createAiRun } from "@omnipaper/database/queries/ai-runs";
import type { AiRuntimeConfig } from "@omnipaper/settings/ai-settings";
import { redactSecrets } from "@omnipaper/shared/redact";

const ERROR_MAX_CHARS = 2000;

export type AiRunTarget = {
  organizationId: string;
  feature: string;
  documentId?: string;
  workflowRunId?: string;
  config: AiRuntimeConfig;
};

export type AiRunReport<T> = {
  value: T;
  status: "succeeded" | "partial" | "no_result";
  result: unknown;
  usage: { inputTokens: number | null; outputTokens: number | null };
  steps: number;
};

// Runs one model call and records it in ai_runs, whether it returns or throws.
export async function withAiRun<T>(
  target: AiRunTarget,
  call: () => Promise<AiRunReport<T>>,
): Promise<{ runId: string; value: T }> {
  const base = {
    organizationId: target.organizationId,
    feature: target.feature,
    documentId: target.documentId ?? null,
    workflowRunId: target.workflowRunId ?? null,
    provider: target.config.provider,
    model: target.config.model,
  };
  const startedAt = Date.now();

  let report: AiRunReport<T>;
  try {
    report = await call();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await createAiRun(db, {
      ...base,
      status: "failed",
      durationMs: Date.now() - startedAt,
      error: redactSecrets(message, target.config.apiKey).slice(0, ERROR_MAX_CHARS),
    });
    throw err;
  }

  const run = await createAiRun(db, {
    ...base,
    status: report.status,
    inputTokens: report.usage.inputTokens,
    outputTokens: report.usage.outputTokens,
    steps: report.steps,
    durationMs: Date.now() - startedAt,
    result: report.result,
  });
  return { runId: run.id, value: report.value };
}

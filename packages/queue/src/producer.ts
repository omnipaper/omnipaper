import { env } from "@omnipaper/env";
import { makeWorkerUtils, runMigrations, type TaskSpec, type WorkerUtils } from "graphile-worker";
import type { z } from "zod";
import { JOB_DEFINITIONS, type JobName, type JobPayload } from "./jobs";

let utilsPromise: Promise<WorkerUtils> | null = null;

function getUtils(): Promise<WorkerUtils> {
  if (!utilsPromise) {
    utilsPromise = (async () => {
      await runMigrations({ connectionString: env.DATABASE_URL });
      return makeWorkerUtils({ connectionString: env.DATABASE_URL });
    })().catch((err: unknown) => {
      // A cached rejection would fail every later enqueue until the process restarts.
      utilsPromise = null;
      throw err;
    });
  }

  return utilsPromise;
}

export type PreparedJob = {
  name: JobName;
  payload: unknown;
  queueName?: string;
  maxAttempts?: number;
};

// A validated job that is not queued yet, for callers that add it inside their own database
// transaction so the job exists exactly when the row it works on does.
export function prepareJob<TName extends JobName>(
  name: TName,
  payload: JobPayload<TName>,
): PreparedJob {
  const definition: { schema: z.ZodType; spec: TaskSpec } = JOB_DEFINITIONS[name];

  return {
    name,
    payload: definition.schema.parse(payload),
    queueName: definition.spec.queueName,
    maxAttempts: definition.spec.maxAttempts,
  };
}

// graphile-worker creates its schema lazily; a transaction that adds jobs needs it to exist first.
export async function ensureQueueSchema(): Promise<void> {
  await getUtils();
}

export async function enqueue<TName extends JobName>(
  name: TName,
  payload: JobPayload<TName>,
): Promise<void> {
  const { schema, spec } = JOB_DEFINITIONS[name];
  const validated = schema.parse(payload);
  const utils = await getUtils();

  await utils.addJob(name, validated as never, spec);
}

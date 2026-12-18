import { sql } from "drizzle-orm";
import type { Database } from "../client";

type DbOrTx = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

export type NewJob = {
  name: string;
  payload: unknown;
  queueName?: string;
  maxAttempts?: number;
};

// Adds graphile-worker jobs through its SQL API, so they commit or roll back with the caller's
// transaction. Payloads are validated by @omnipaper/queue before they get here.
export async function createJobs(tx: DbOrTx, jobs: NewJob[]) {
  for (const job of jobs) {
    await tx.execute(
      sql`select graphile_worker.add_job(
        ${job.name},
        payload => ${JSON.stringify(job.payload)}::json,
        queue_name => ${job.queueName ?? null},
        max_attempts => ${job.maxAttempts ?? null}
      )`,
    );
  }
}

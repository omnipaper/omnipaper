import type { JobHelpers } from "graphile-worker";

// Thrown for failures another attempt can't fix (a corrupt file, missing configuration). Anything
// else a task throws is treated as transient and left to graphile-worker's retries.
export class PermanentTaskError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PermanentTaskError";
  }
}

export function shouldRetry(err: unknown, helpers: JobHelpers): boolean {
  return !(err instanceof PermanentTaskError) && helpers.job.attempts < helpers.job.max_attempts;
}

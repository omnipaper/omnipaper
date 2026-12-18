import { describe, expect, it } from "bun:test";
import type { JobHelpers } from "graphile-worker";
import { PermanentTaskError, shouldRetry } from "./retry";

const helpers = (attempts: number, maxAttempts: number) =>
  ({ job: { attempts, max_attempts: maxAttempts } }) as unknown as JobHelpers;

describe("shouldRetry", () => {
  it("retries an unknown error while attempts remain", () => {
    expect(shouldRetry(new Error("socket hang up"), helpers(1, 10))).toBe(true);
  });

  it("stops on the last attempt", () => {
    expect(shouldRetry(new Error("socket hang up"), helpers(10, 10))).toBe(false);
  });

  it("never retries a permanent error", () => {
    expect(shouldRetry(new PermanentTaskError("corrupt file"), helpers(1, 10))).toBe(false);
  });
});

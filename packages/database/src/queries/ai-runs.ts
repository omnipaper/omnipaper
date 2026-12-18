import type { Database } from "../client";
import { aiRuns, type NewAiRun } from "../schema";

export type CreateAiRunInput = Omit<NewAiRun, "id" | "createdAt">;

export async function createAiRun(db: Database, input: CreateAiRunInput) {
  const [run] = await db.insert(aiRuns).values(input).returning({ id: aiRuns.id });
  if (!run) {
    throw new Error("ai run insert returned no row");
  }
  return run;
}

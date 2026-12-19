import { normalizeStoragePath } from "@omnipaper/shared/storage-paths";

export const SCORED_FIELDS = ["documentType", "storagePath", "documentDate"] as const;

export type ScoredField = (typeof SCORED_FIELDS)[number];

// A field left out of the expected answer is not judged; null means "should stay empty".
export type Answer = Partial<Record<ScoredField, string | null>> & { tags?: string[] };

// The comment says what went wrong, so a score below 1 can be read without opening the trace.
export type Score = { name: string; value: number; comment?: string };

function comparable(field: ScoredField, value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return field === "storagePath" ? normalizeStoragePath(value) : value.trim();
}

function tagSet(tags: string[] | undefined): Set<string> {
  return new Set((tags ?? []).map((tag) => tag.trim().toLowerCase()));
}

export function scoreAnswer(expected: Answer, predicted: Answer): Score[] {
  const scores: Score[] = [];

  for (const field of SCORED_FIELDS) {
    if (expected[field] !== undefined) {
      const want = comparable(field, expected[field]);
      const got = comparable(field, predicted[field]);
      scores.push(
        want === got
          ? { name: field, value: 1 }
          : {
              name: field,
              value: 0,
              comment: `expected ${want ?? "nothing"}, got ${got ?? "nothing"}`,
            },
      );
    }
  }

  if (expected.tags) {
    const want = tagSet(expected.tags);
    const got = tagSet(predicted.tags);
    const missed = [...want].filter((tag) => !got.has(tag));
    const extra = [...got].filter((tag) => !want.has(tag));
    const hit = got.size - extra.length;
    if (want.size > 0) {
      scores.push({
        name: "tags_found",
        value: hit / want.size,
        comment: missed.length > 0 ? `missed: ${missed.join(", ")}` : undefined,
      });
    }
    // No tags expected and none proposed is a right answer, not a missing score.
    if (got.size > 0 || want.size === 0) {
      scores.push({
        name: "tags_correct",
        value: got.size === 0 ? 1 : hit / got.size,
        comment: extra.length > 0 ? `extra: ${extra.join(", ")}` : undefined,
      });
    }
  }

  return scores;
}

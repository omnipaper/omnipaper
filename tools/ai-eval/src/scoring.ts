import { normalizeStoragePath } from "@omnipaper/shared/storage-paths";

export const SCORED_FIELDS = ["documentType", "storagePath", "documentDate"] as const;

export type ScoredField = (typeof SCORED_FIELDS)[number];

// A field left out of the expected answer is not judged; null means "should stay empty".
export type Answer = Partial<Record<ScoredField, string | null>> & { tags?: string[] };

export type Score = { name: string; value: number };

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
      const match = comparable(field, expected[field]) === comparable(field, predicted[field]);
      scores.push({ name: field, value: match ? 1 : 0 });
    }
  }

  if (expected.tags) {
    const want = tagSet(expected.tags);
    const got = tagSet(predicted.tags);
    const hit = [...got].filter((tag) => want.has(tag)).length;
    if (want.size > 0) {
      scores.push({ name: "tags_found", value: hit / want.size });
    }
    // No tags expected and none proposed is a right answer, not a missing score.
    if (got.size > 0 || want.size === 0) {
      scores.push({ name: "tags_correct", value: got.size === 0 ? 1 : hit / got.size });
    }
  }

  return scores;
}

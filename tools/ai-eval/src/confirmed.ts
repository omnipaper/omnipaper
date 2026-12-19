import type { FieldChangeValue, FieldSource } from "@omnipaper/shared/field-changes";

type TagJournalRow = {
  oldValue: FieldChangeValue | null;
  newValue: FieldChangeValue | null;
  source: FieldSource;
};

// What a person vouched for, or null when nobody did. A value AI or a workflow set and nobody
// touched is no evidence either way. A value with no journal row predates the journal and counts.
export function confirmedValue(input: {
  value: string | null;
  source: FieldSource | undefined;
}): { expected: string | null } | null {
  if (input.source === "human") {
    return { expected: input.value };
  }
  if (input.source === undefined && input.value !== null) {
    return { expected: input.value };
  }
  return null;
}

// Reviewed means a person added or removed a tag, or a tag predates the journal. Tags AI may not
// assign are left out: the classifier is never offered them.
export function confirmedTags(input: {
  currentTagIds: string[];
  journal: TagJournalRow[];
  eligibleTagIds: Set<string>;
}): Set<string> | null {
  const journaled = new Set<string>();
  for (const row of input.journal) {
    if (row.newValue && "id" in row.newValue) {
      journaled.add(row.newValue.id);
    }
  }
  const reviewed =
    input.journal.some((row) => row.source === "human") ||
    input.currentTagIds.some((id) => !journaled.has(id));
  if (!reviewed) {
    return null;
  }
  return new Set(input.currentTagIds.filter((id) => input.eligibleTagIds.has(id)));
}

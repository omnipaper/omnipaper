import type { FieldChangeValue, FieldSource } from "@omnipaper/shared/field-changes";

// A human edit locks the field, including a deliberate clear. A value with no journal row
// predates the journal and counts as human-set.
export function aiMayWrite(hasValue: boolean, source: FieldSource | undefined): boolean {
  if (source === undefined) {
    return !hasValue;
  }
  return source !== "human";
}

export type TagChangeRow = {
  oldValue: FieldChangeValue | null;
  newValue: FieldChangeValue | null;
  source: FieldSource;
};

function tagId(value: FieldChangeValue | null): string | null {
  return value && "id" in value ? value.id : null;
}

// Tags a human took off and nobody put back since. Rows are the tag journal, oldest first.
export function tagIdsRemovedByHuman(rows: TagChangeRow[]): Set<string> {
  const removed = new Set<string>();
  for (const row of rows) {
    const added = tagId(row.newValue);
    if (added) {
      removed.delete(added);
    }
    const dropped = tagId(row.oldValue);
    if (dropped && row.source === "human") {
      removed.add(dropped);
    }
  }
  return removed;
}

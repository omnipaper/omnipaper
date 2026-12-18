import type { AiSuggestionValue } from "./workflows/ai-assign";

function singleValueKey(value: Exclude<AiSuggestionValue, { existingIds: string[] }>): string {
  if ("id" in value) {
    return `id:${value.id}`;
  }
  if ("selectOptionId" in value) {
    return `option:${value.selectOptionId}`;
  }
  if ("newOptionLabel" in value) {
    return `new-option:${value.newOptionLabel.toLowerCase()}`;
  }
  return `value:${value.value}`;
}

// What is left of a proposal after dropping everything the user already rejected for this field.
// Tags are rejected one by one; every other field is rejected by exact value. Null: nothing left.
export function withoutDismissed(
  value: AiSuggestionValue,
  dismissed: AiSuggestionValue[],
): AiSuggestionValue | null {
  if ("existingIds" in value) {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const prior of dismissed) {
      if ("existingIds" in prior) {
        for (const id of prior.existingIds) {
          ids.add(id);
        }
        for (const name of prior.newNames) {
          names.add(name.toLowerCase());
        }
      }
    }
    const existingIds = value.existingIds.filter((id) => !ids.has(id));
    const newNames = value.newNames.filter((name) => !names.has(name.toLowerCase()));
    return existingIds.length > 0 || newNames.length > 0 ? { existingIds, newNames } : null;
  }

  const key = singleValueKey(value);
  const rejected = dismissed.some(
    (prior) => !("existingIds" in prior) && singleValueKey(prior) === key,
  );
  return rejected ? null : value;
}

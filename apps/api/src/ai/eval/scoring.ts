import type { FieldChangeValue, FieldSource } from "@omnipaper/shared/field-changes";

export const SCORED_FIELDS = ["documentType", "storagePath", "documentDate"] as const;

export type ScoredField = (typeof SCORED_FIELDS)[number];

export type FieldVerdict = "hit" | "wrong" | "missing";

export type TagScore = { hit: number; missed: number; extra: number };

export type DocumentScore = {
  documentId: string;
  fields: Partial<Record<ScoredField, FieldVerdict>>;
  tags?: TagScore;
  error?: string;
};

type TagJournalRow = {
  oldValue: FieldChangeValue | null;
  newValue: FieldChangeValue | null;
  source: FieldSource;
};

// The value a person vouched for, or null when nobody did. A value AI or a workflow set and
// nobody touched is not evidence either way, so the field is left out of the score. A value with
// no journal row predates the journal and counts as set by a person, as in the AI write rule.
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

export function scoreField(expected: string | null, predicted: string | null): FieldVerdict {
  if (expected === predicted) {
    return "hit";
  }
  return predicted === null ? "missing" : "wrong";
}

// The tag set a person vouched for, or null when nobody reviewed the document's tags. Reviewed
// means a person added or removed a tag at least once, or a tag predates the journal. Tags AI may
// not assign are left out: the classifier is never offered them.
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

export function scoreTags(expected: Set<string>, predicted: Set<string>): TagScore {
  let hit = 0;
  for (const id of predicted) {
    if (expected.has(id)) {
      hit += 1;
    }
  }
  return { hit, missed: expected.size - hit, extra: predicted.size - hit };
}

export type EvalSummary = {
  documents: number;
  errors: number;
  fields: Record<ScoredField, { judged: number; hit: number; wrong: number; missing: number }>;
  tags: { documents: number } & TagScore;
};

export function summarize(scores: DocumentScore[]): EvalSummary {
  const emptyField = () => ({ judged: 0, hit: 0, wrong: 0, missing: 0 });
  const summary: EvalSummary = {
    documents: scores.length,
    errors: scores.filter((score) => score.error).length,
    fields: {
      documentType: emptyField(),
      storagePath: emptyField(),
      documentDate: emptyField(),
    },
    tags: { documents: 0, hit: 0, missed: 0, extra: 0 },
  };

  for (const score of scores) {
    for (const field of SCORED_FIELDS) {
      const verdict = score.fields[field];
      if (verdict) {
        summary.fields[field].judged += 1;
        summary.fields[field][verdict] += 1;
      }
    }
    if (score.tags) {
      summary.tags.documents += 1;
      summary.tags.hit += score.tags.hit;
      summary.tags.missed += score.tags.missed;
      summary.tags.extra += score.tags.extra;
    }
  }
  return summary;
}

function percent(part: number, whole: number): string {
  return whole === 0 ? "-" : `${Math.round((part / whole) * 100)}%`;
}

export function formatSummary(summary: EvalSummary): string {
  const lines = [
    `Documents scored: ${summary.documents}${summary.errors > 0 ? ` (${summary.errors} failed)` : ""}`,
    "",
    "Field          Judged   Hit          Wrong   Missing",
  ];
  for (const field of SCORED_FIELDS) {
    const row = summary.fields[field];
    lines.push(
      [
        field.padEnd(14),
        String(row.judged).padEnd(8),
        `${row.hit} (${percent(row.hit, row.judged)})`.padEnd(12),
        String(row.wrong).padEnd(7),
        String(row.missing),
      ].join(" "),
    );
  }
  const tags = summary.tags;
  const predicted = tags.hit + tags.extra;
  const expected = tags.hit + tags.missed;
  lines.push(
    "",
    `Tags (${tags.documents} documents): hit ${tags.hit}, missed ${tags.missed}, extra ${tags.extra}`,
    `  of the tags AI proposed, ${percent(tags.hit, predicted)} were right; of the tags that belong, it found ${percent(tags.hit, expected)}`,
  );
  return lines.join("\n");
}

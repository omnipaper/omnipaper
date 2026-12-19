import { describe, expect, test } from "bun:test";
import {
  confirmedTags,
  confirmedValue,
  formatSummary,
  scoreField,
  scoreTags,
  summarize,
} from "./scoring";

describe("confirmedValue", () => {
  test("a value a person set is the expected answer", () => {
    expect(confirmedValue({ value: "dtype_1", source: "human" })).toEqual({ expected: "dtype_1" });
  });

  test("a field a person cleared expects no answer", () => {
    expect(confirmedValue({ value: null, source: "human" })).toEqual({ expected: null });
  });

  test("a value with no journal row predates the journal and counts", () => {
    expect(confirmedValue({ value: "dtype_1", source: undefined })).toEqual({
      expected: "dtype_1",
    });
  });

  test("a value AI set and nobody touched is not judged", () => {
    expect(confirmedValue({ value: "dtype_1", source: "ai" })).toBeNull();
  });

  test("an empty field nobody touched is not judged", () => {
    expect(confirmedValue({ value: null, source: undefined })).toBeNull();
  });
});

describe("scoreField", () => {
  test("the same value is a hit", () => {
    expect(scoreField("a", "a")).toBe("hit");
  });

  test("no answer where one was expected is missing", () => {
    expect(scoreField("a", null)).toBe("missing");
  });

  test("a different value is wrong", () => {
    expect(scoreField("a", "b")).toBe("wrong");
  });

  test("an answer for a field a person cleared is wrong", () => {
    expect(scoreField(null, "a")).toBe("wrong");
  });

  test("no answer for a cleared field is a hit", () => {
    expect(scoreField(null, null)).toBe("hit");
  });
});

describe("confirmedTags", () => {
  const eligibleTagIds = new Set(["t1", "t2"]);
  const added = (id: string, source: "human" | "ai" | "workflow") => ({
    oldValue: null,
    newValue: { id, name: id },
    source,
  });

  test("tags only AI touched are not judged", () => {
    expect(
      confirmedTags({ currentTagIds: ["t1"], journal: [added("t1", "ai")], eligibleTagIds }),
    ).toBeNull();
  });

  test("once a person edited the tags, the current set is the answer", () => {
    const journal = [added("t1", "ai"), added("t2", "human")];
    expect(confirmedTags({ currentTagIds: ["t1", "t2"], journal, eligibleTagIds })).toEqual(
      new Set(["t1", "t2"]),
    );
  });

  test("a person removing every tag confirms an empty set", () => {
    const journal = [
      added("t1", "ai"),
      { oldValue: { id: "t1", name: "t1" }, newValue: null, source: "human" as const },
    ];
    expect(confirmedTags({ currentTagIds: [], journal, eligibleTagIds })).toEqual(new Set());
  });

  test("a tag with no journal row predates the journal and counts", () => {
    expect(confirmedTags({ currentTagIds: ["t1"], journal: [], eligibleTagIds })).toEqual(
      new Set(["t1"]),
    );
  });

  test("tags AI may not assign are left out of the answer", () => {
    const journal = [added("status", "human")];
    expect(confirmedTags({ currentTagIds: ["status", "t1"], journal, eligibleTagIds })).toEqual(
      new Set(["t1"]),
    );
  });

  test("a document with no tags and no history is not judged", () => {
    expect(confirmedTags({ currentTagIds: [], journal: [], eligibleTagIds })).toBeNull();
  });
});

describe("scoreTags", () => {
  test("counts hits, misses and extras", () => {
    expect(scoreTags(new Set(["a", "b", "c"]), new Set(["b", "c", "d"]))).toEqual({
      hit: 2,
      missed: 1,
      extra: 1,
    });
  });
});

describe("summarize", () => {
  const summary = summarize([
    { documentId: "d1", fields: { documentType: "hit", storagePath: "wrong" } },
    {
      documentId: "d2",
      fields: { documentType: "missing" },
      tags: { hit: 2, missed: 1, extra: 0 },
    },
    { documentId: "d3", fields: {}, error: "timeout" },
  ]);

  test("counts each field only where it was judged", () => {
    expect(summary.fields.documentType).toEqual({ judged: 2, hit: 1, wrong: 0, missing: 1 });
    expect(summary.fields.storagePath).toEqual({ judged: 1, hit: 0, wrong: 1, missing: 0 });
    expect(summary.fields.documentDate.judged).toBe(0);
  });

  test("adds up tags and failures", () => {
    expect(summary.tags).toEqual({ documents: 1, hit: 2, missed: 1, extra: 0 });
    expect(summary.errors).toBe(1);
  });

  test("the report carries numbers only", () => {
    const report = formatSummary(summary);
    expect(report).toContain("Documents scored: 3 (1 failed)");
    expect(report).toContain("documentType");
    expect(report).toContain("1 (50%)");
    expect(report).not.toContain("d1");
  });
});

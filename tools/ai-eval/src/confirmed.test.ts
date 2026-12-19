import { describe, expect, test } from "bun:test";
import { confirmedTags, confirmedValue } from "./confirmed";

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

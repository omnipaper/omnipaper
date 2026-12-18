import { describe, expect, test } from "bun:test";
import { aiMayWrite, type TagChangeRow, tagIdsRemovedByHuman } from "./ai-write-policy";

describe("aiMayWrite", () => {
  test("an empty field that was never journaled is free to fill", () => {
    expect(aiMayWrite(false, undefined)).toBe(true);
  });

  test("a value with no journal row counts as human-set", () => {
    expect(aiMayWrite(true, undefined)).toBe(false);
  });

  test("a value AI set itself may be replaced", () => {
    expect(aiMayWrite(true, "ai")).toBe(true);
  });

  test("a human-set value is locked", () => {
    expect(aiMayWrite(true, "human")).toBe(false);
  });

  test("a field a human cleared stays empty", () => {
    expect(aiMayWrite(false, "human")).toBe(false);
  });
});

describe("tagIdsRemovedByHuman", () => {
  const tag = { id: "tag_1", name: "urgent" };
  const add = (source: TagChangeRow["source"]): TagChangeRow => ({
    oldValue: null,
    newValue: tag,
    source,
  });
  const remove = (source: TagChangeRow["source"]): TagChangeRow => ({
    oldValue: tag,
    newValue: null,
    source,
  });

  test("a tag AI added and a human removed is blocked", () => {
    expect([...tagIdsRemovedByHuman([add("ai"), remove("human")])]).toEqual(["tag_1"]);
  });

  test("a tag a human put back is no longer blocked", () => {
    const rows = [add("ai"), remove("human"), add("human")];
    expect(tagIdsRemovedByHuman(rows).size).toBe(0);
  });

  test("a removal that was not made by a human does not block", () => {
    expect(tagIdsRemovedByHuman([add("human"), remove("ai")]).size).toBe(0);
  });

  test("other tags are unaffected", () => {
    const other: TagChangeRow = {
      oldValue: null,
      newValue: { id: "tag_2", name: "invoice" },
      source: "ai",
    };
    expect([...tagIdsRemovedByHuman([add("ai"), other, remove("human")])]).toEqual(["tag_1"]);
  });
});

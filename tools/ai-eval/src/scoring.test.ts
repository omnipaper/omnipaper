import { describe, expect, test } from "bun:test";
import { scoreAnswer } from "./scoring";

describe("scoreAnswer", () => {
  test("scores each expected field as 1 or 0", () => {
    const scores = scoreAnswer(
      { documentType: "Invoice", storagePath: "Company/Costs", documentDate: "2026-11-30" },
      { documentType: "Invoice", storagePath: "Home/Bills", documentDate: null },
    );

    expect(scores).toEqual([
      { name: "documentType", value: 1 },
      { name: "storagePath", value: 0, comment: "expected /Company/Costs, got /Home/Bills" },
      { name: "documentDate", value: 0, comment: "expected 2026-11-30, got nothing" },
    ]);
  });

  test("leaves out fields the expected answer does not mention", () => {
    const scores = scoreAnswer({ documentType: "Invoice" }, { storagePath: "Home/Bills" });

    expect(scores).toEqual([
      { name: "documentType", value: 0, comment: "expected Invoice, got nothing" },
    ]);
  });

  test("counts an empty answer as right when the field should stay empty", () => {
    const scores = scoreAnswer({ documentType: null }, {});

    expect(scores).toEqual([{ name: "documentType", value: 1 }]);
  });

  test("counts a value as wrong when the field should stay empty", () => {
    const scores = scoreAnswer({ documentType: null }, { documentType: "Invoice" });

    expect(scores).toEqual([
      { name: "documentType", value: 0, comment: "expected nothing, got Invoice" },
    ]);
  });

  test("compares storage paths in their normalized form", () => {
    const scores = scoreAnswer(
      { storagePath: "Company/Costs" },
      { storagePath: "/Company/Costs/" },
    );

    expect(scores).toEqual([{ name: "storagePath", value: 1 }]);
  });

  test("scores tags by how many were found and how many proposed were right", () => {
    const scores = scoreAnswer({ tags: ["hosting", "company"] }, { tags: ["Hosting", "taxes"] });

    expect(scores).toEqual([
      { name: "tags_found", value: 0.5, comment: "missed: company" },
      { name: "tags_correct", value: 0.5, comment: "extra: taxes" },
    ]);
  });

  test("gives no tags_correct score when tags were expected and none proposed", () => {
    const scores = scoreAnswer({ tags: ["hosting"] }, { tags: [] });

    expect(scores).toEqual([{ name: "tags_found", value: 0, comment: "missed: hosting" }]);
  });

  test("counts no tags as right when none were expected", () => {
    expect(scoreAnswer({ tags: [] }, {})).toEqual([{ name: "tags_correct", value: 1 }]);
  });

  test("counts any tag as wrong when none were expected", () => {
    expect(scoreAnswer({ tags: [] }, { tags: ["hosting"] })).toEqual([
      { name: "tags_correct", value: 0, comment: "extra: hosting" },
    ]);
  });

  test("does not score tags the expected answer does not mention", () => {
    expect(scoreAnswer({}, { tags: ["hosting"] })).toEqual([]);
  });
});

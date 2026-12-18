import { describe, expect, test } from "bun:test";
import { withoutDismissed } from "./ai-suggestion-values";

describe("withoutDismissed", () => {
  test("a value never rejected is kept", () => {
    expect(withoutDismissed({ id: "path_1" }, [])).toEqual({ id: "path_1" });
  });

  test("a value rejected before is dropped", () => {
    expect(withoutDismissed({ id: "path_1" }, [{ id: "path_1" }])).toBeNull();
  });

  test("a different value for the same field is kept", () => {
    expect(withoutDismissed({ id: "path_2" }, [{ id: "path_1" }])).toEqual({ id: "path_2" });
  });

  test("every earlier rejection counts, not only the latest", () => {
    const dismissed = [{ value: "2026-01-01" }, { value: "2026-02-01" }];
    expect(withoutDismissed({ value: "2026-01-01" }, dismissed)).toBeNull();
  });

  test("an id and a plain value with the same text are different proposals", () => {
    expect(withoutDismissed({ value: "x" }, [{ id: "x" }])).toEqual({ value: "x" });
  });

  test("a new select option is compared without case", () => {
    expect(
      withoutDismissed({ newOptionLabel: "Hosting" }, [{ newOptionLabel: "hosting" }]),
    ).toBeNull();
  });

  test("tags are rejected one by one", () => {
    const dismissed = [{ existingIds: ["tag_hosting", "tag_urgent"], newNames: ["Draft"] }];
    expect(
      withoutDismissed(
        { existingIds: ["tag_hosting", "tag_invoice"], newNames: ["draft", "Paid"] },
        dismissed,
      ),
    ).toEqual({ existingIds: ["tag_invoice"], newNames: ["Paid"] });
  });

  test("a tag proposal with nothing new left is dropped", () => {
    const dismissed = [{ existingIds: ["tag_hosting"], newNames: [] }];
    expect(withoutDismissed({ existingIds: ["tag_hosting"], newNames: [] }, dismissed)).toBeNull();
  });
});

import { describe, expect, test } from "bun:test";
import { formatDateParts, isDateFormat } from "./date-formats";

describe("formatDateParts", () => {
  const date = { year: 2026, month: 3, day: 4 };

  test("writes each format with zero-padded day and month", () => {
    expect(formatDateParts(date, "dd.mm.yyyy")).toBe("04.03.2026");
    expect(formatDateParts(date, "dd/mm/yyyy")).toBe("04/03/2026");
    expect(formatDateParts(date, "mm/dd/yyyy")).toBe("03/04/2026");
    expect(formatDateParts(date, "yyyy-mm-dd")).toBe("2026-03-04");
  });
});

describe("isDateFormat", () => {
  test("accepts only the listed formats", () => {
    expect(isDateFormat("dd.mm.yyyy")).toBe(true);
    expect(isDateFormat("auto")).toBe(false);
    expect(isDateFormat(null)).toBe(false);
  });
});

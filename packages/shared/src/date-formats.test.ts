import { describe, expect, test } from "bun:test";
import {
  dateFormatLabel,
  formatDateParts,
  isDateFormat,
  resolveLocaleDateFormat,
} from "./date-formats";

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

describe("resolveLocaleDateFormat", () => {
  test("maps a locale to the listed format closest to its numeric dates", () => {
    expect(resolveLocaleDateFormat("pl-PL")).toBe("dd.mm.yyyy");
    expect(resolveLocaleDateFormat("de-DE")).toBe("dd.mm.yyyy");
    expect(resolveLocaleDateFormat("en-GB")).toBe("dd/mm/yyyy");
    expect(resolveLocaleDateFormat("en-US")).toBe("mm/dd/yyyy");
    expect(resolveLocaleDateFormat("sv-SE")).toBe("yyyy-mm-dd");
    expect(resolveLocaleDateFormat("ja-JP")).toBe("yyyy-mm-dd");
  });
});

describe("dateFormatLabel", () => {
  test("shows the pattern", () => {
    expect(dateFormatLabel("dd.mm.yyyy")).toBe("DD.MM.YYYY");
  });
});

// How a user wants calendar dates shown. Null on the user means "follow the browser", which
// still lands on one of these four (see resolveLocaleDateFormat), so every date looks the same way.
// Stored dates stay YYYY-MM-DD regardless; this only changes what people see.
export const DATE_FORMATS = ["dd.mm.yyyy", "dd/mm/yyyy", "mm/dd/yyyy", "yyyy-mm-dd"] as const;

export type DateFormat = (typeof DATE_FORMATS)[number];

export function isDateFormat(value: unknown): value is DateFormat {
  return typeof value === "string" && (DATE_FORMATS as readonly string[]).includes(value);
}

export function formatDateParts(
  parts: { year: number; month: number; day: number },
  format: DateFormat,
): string {
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  const yyyy = String(parts.year).padStart(4, "0");
  switch (format) {
    case "dd.mm.yyyy":
      return `${dd}.${mm}.${yyyy}`;
    case "dd/mm/yyyy":
      return `${dd}/${mm}/${yyyy}`;
    case "mm/dd/yyyy":
      return `${mm}/${dd}/${yyyy}`;
    case "yyyy-mm-dd":
      return `${yyyy}-${mm}-${dd}`;
  }
}

export function dateFormatLabel(format: DateFormat): string {
  return format.toUpperCase();
}

// The listed format closest to how a locale writes a numeric date: order of day, month and year,
// and for day-first locales whether they separate with dots.
export function resolveLocaleDateFormat(locale?: string): DateFormat {
  const parts = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date(2026, 11, 31));
  const first = parts.find((part) => part.type !== "literal")?.type;
  if (first === "year") {
    return "yyyy-mm-dd";
  }
  if (first === "month") {
    return "mm/dd/yyyy";
  }
  const separator = parts.find((part) => part.type === "literal")?.value.trim();
  return separator === "." ? "dd.mm.yyyy" : "dd/mm/yyyy";
}

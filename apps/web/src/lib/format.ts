import {
  type DateFormat,
  formatDateParts,
  isDateFormat,
  resolveLocaleDateFormat,
} from "@omnipaper/shared/date-formats";
import { normalizeMimeType, UPLOAD_FORMATS } from "@omnipaper/shared/formats";

export const EMPTY_LABEL = "—";

// "Automatic" is the listed format closest to the browser's, so it matches one of the choices.
export const AUTOMATIC_DATE_FORMAT = resolveLocaleDateFormat();

// The signed-in user's choice, set by the org layout from the session. Module state rather than
// context so plain helpers (table column renderers, filter labels) can format without hooks; the
// layout remounts its page when the choice changes, so everything renders again with it.
let dateFormat: DateFormat | null = null;
export function setDateFormatPreference(value: unknown) {
  dateFormat = isDateFormat(value) ? value : null;
}

function formatDate(date: Date): string {
  return formatDateParts(
    { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() },
    dateFormat ?? AUTOMATIC_DATE_FORMAT,
  );
}

export function formatInstantDate(value: string | Date): string {
  return formatDate(new Date(value));
}

const RELATIVE_DAY = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
export function formatRelativeDay(value: string | Date): string {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(value))) / 86_400_000);
  if (days <= 0) {
    return "today";
  }
  if (days < 7) {
    return RELATIVE_DAY.format(-days, "day");
  }
  if (days < 30) {
    return RELATIVE_DAY.format(-Math.round(days / 7), "week");
  }
  if (days < 365) {
    return RELATIVE_DAY.format(-Math.round(days / 30), "month");
  }
  return RELATIVE_DAY.format(-Math.round(days / 365), "year");
}
export function formatCalendarDate(value: string): string {
  return formatDate(new Date(`${value}T00:00:00`));
}
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function fileTypeLabel(mimeType: string): string {
  const normalized = normalizeMimeType(mimeType);
  const format = UPLOAD_FORMATS.find((f) => f.mimeTypes.some((m) => m === normalized));
  return format ? format.id.toUpperCase() : mimeType;
}

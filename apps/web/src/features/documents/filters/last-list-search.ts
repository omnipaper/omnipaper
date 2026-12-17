import { documentSearchSchema } from "./search-schema";
import type { DocumentSearch } from "./types";

const storageKey = (orgId: string) => `omnipaper.documents.lastSearch.${orgId}`;

export function saveLastListSearch(
  orgId: string,
  search: DocumentSearch,
  source: "home" | "library" | "folders" = "library",
) {
  try {
    sessionStorage.setItem(storageKey(orgId), JSON.stringify({ ...search, source }));
  } catch {
    // ignore write failures (private mode, quota) — worst case Back lands on the bare list
  }
}

export function lastListRoute(orgId: string) {
  try {
    const raw = sessionStorage.getItem(storageKey(orgId));
    if (raw) {
      const { source } = JSON.parse(raw) as { source?: string };
      if (source === "home") return "/dashboard/orgs/$orgId" as const;
      if (source === "folders") return "/dashboard/orgs/$orgId/documents/fileview" as const;
    }
  } catch {
    // When storage is unavailable, fall back to the library.
  }
  return "/dashboard/orgs/$orgId/documents" as const;
}

export function getLastListSearch(orgId: string): DocumentSearch {
  try {
    const raw = sessionStorage.getItem(storageKey(orgId));
    if (raw) {
      return documentSearchSchema(JSON.parse(raw));
    }
  } catch {}
  return {};
}

import { db } from "@omnipaper/database/client";
import {
  createCatalogDescription,
  getCatalogDescriptionHistory,
} from "@omnipaper/database/queries/catalog-descriptions";
import type { CatalogDescription } from "@omnipaper/database/schema";
import { getAiRuntimeConfig, getAutoDescriptions } from "@omnipaper/settings/ai-settings";
import { CATALOG_KINDS, type CatalogKind } from "@omnipaper/shared/catalog-descriptions";
import { CATALOG_SOURCES, type CatalogEntry } from "../lib/catalog-entries";
import { taskLogger } from "../logger";
import { reviewFieldDescription, writeFieldDescription } from "./field-description";

// Fewer documents than this say too little about what an entry is for.
const MIN_DOCUMENTS = 3;
// Per organization and night, so a large catalog fills in over a few days instead of firing
// hundreds of model calls at once.
const MAX_PER_RUN = 20;

// A description is checked again once its entry grew by this many documents and by this share.
const MIN_NEW_DOCUMENTS = 5;
const MIN_GROWTH = 0.5;
const DAY_MS = 86_400_000;

type Scope = { organizationId: string; kind: CatalogKind };

// Model calls left for this organization tonight, shared by both passes.
type Budget = { remaining: number };

// Keeps catalog descriptions useful without anyone maintaining them: writes the missing ones,
// then checks the ones whose entry has grown a lot since they were written.
export async function maintainCatalogDescriptions(organizationId: string) {
  if (!(await getAutoDescriptions()) || !(await getAiRuntimeConfig()).ok) {
    return;
  }

  const history = Map.groupBy(
    await getCatalogDescriptionHistory(db, { organizationId }),
    (row) => row.entryId,
  );
  const budget: Budget = { remaining: MAX_PER_RUN };

  for (const kind of CATALOG_KINDS) {
    const scope = { organizationId, kind };
    const entries = await CATALOG_SOURCES[kind].list(organizationId);

    for (const entry of entries) {
      if (!entry.aiEligible) {
        continue;
      }
      const rows = history.get(entry.id) ?? [];
      // One entry the model keeps failing on must not block the rest, tonight or any other night.
      const pass = entry.description
        ? refreshDescription(scope, { entry, entries, rows, budget })
        : writeMissingDescription(scope, { entry, entries, rows, budget });
      await pass.catch((error: unknown) => {
        taskLogger.warn({ ...scope, entryId: entry.id, error }, "description failed");
      });
    }
  }
}

type Pass = {
  entry: CatalogEntry;
  entries: CatalogEntry[];
  rows: CatalogDescription[];
  budget: Budget;
};

// An entry that ever had a description recorded and is empty now was cleared on purpose.
async function writeMissingDescription(scope: Scope, { entry, entries, rows, budget }: Pass) {
  if (rows.length > 0 || entry.documentCount < MIN_DOCUMENTS || budget.remaining === 0) {
    return;
  }
  budget.remaining -= 1;

  const text = await writeFieldDescription({
    ...scope,
    id: entry.id,
    name: entry.name,
    details: entry.details,
    siblings: entries.filter((other) => other.id !== entry.id),
  });
  const source = CATALOG_SOURCES[scope.kind];
  if (!text || (await source.currentDescription(scope.organizationId, entry.id))) {
    return;
  }

  await source.save(scope.organizationId, entry.id, text);
  await record(scope, entry, { text, status: "applied" });
  taskLogger.info({ ...scope, entryId: entry.id }, "wrote a missing description");
}

async function refreshDescription(scope: Scope, { entry, entries, rows, budget }: Pass) {
  const current = entry.description ?? "";
  const latest = rows.at(-1);
  // A description older than this history gets a starting point; its growth counts from today.
  if (!latest) {
    await record(scope, entry, { text: current, status: "unchanged", author: "human" });
    return;
  }

  const grown = entry.documentCount - latest.documentCount;
  if (
    rows.some((row) => row.status === "proposed") ||
    grown < MIN_NEW_DOCUMENTS ||
    grown < latest.documentCount * MIN_GROWTH ||
    budget.remaining === 0
  ) {
    return;
  }
  budget.remaining -= 1;

  const applied = rows.findLast((row) => row.status === "applied");
  const written = applied ?? latest;
  const rewrite = await reviewFieldDescription(
    {
      ...scope,
      id: entry.id,
      name: entry.name,
      details: entry.details,
      siblings: entries.filter((other) => other.id !== entry.id),
    },
    {
      current,
      author: applied?.author ?? "human",
      ageDays: Math.round((Date.now() - written.createdAt.getTime()) / DAY_MS),
      documentsThen: written.documentCount,
      documentsNow: entry.documentCount,
      rejected: rows.findLast((row) => row.status === "rejected")?.text ?? undefined,
    },
  );
  const source = CATALOG_SOURCES[scope.kind];
  if ((await source.currentDescription(scope.organizationId, entry.id)) !== entry.description) {
    return;
  }
  if (rewrite === null) {
    await record(scope, entry, { text: current, status: "unchanged" });
    return;
  }

  // Only a description the AI wrote and nobody approved is the AI's to replace.
  const ownedByAi = applied?.author === "ai" && applied.createdBy === null;
  if (ownedByAi) {
    await source.save(scope.organizationId, entry.id, rewrite);
  }
  await record(scope, entry, { text: rewrite, status: ownedByAi ? "applied" : "proposed" });
  taskLogger.info(
    { ...scope, entryId: entry.id },
    ownedByAi ? "refreshed a description" : "proposed a new description",
  );
}

function record(
  scope: Scope,
  entry: CatalogEntry,
  row: { text: string; status: CatalogDescription["status"]; author?: "human" | "ai" },
) {
  return createCatalogDescription(db, {
    ...scope,
    entryId: entry.id,
    text: row.text,
    status: row.status,
    author: row.author ?? "ai",
    createdBy: null,
  });
}

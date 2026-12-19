import { parseArgs } from "node:util";
import { LangfuseClient } from "@langfuse/client";
import { buildClassifyCatalog } from "@omnipaper/ai/classify-catalog";
import { createDatabase } from "@omnipaper/database/client";
import { getDocumentFieldChanges, getLatestFieldSources } from "@omnipaper/database/field-changes";
import { getOrgDocumentTypes } from "@omnipaper/database/queries/document-types";
import {
  getDocumentCountsByOrganization,
  getDocumentsForEvaluation,
} from "@omnipaper/database/queries/documents";
import { getOrgStoragePaths } from "@omnipaper/database/queries/storage-paths";
import { getOrgTags, getTagsByDocumentIds } from "@omnipaper/database/queries/tags";
import { env } from "@omnipaper/env";
import { z } from "zod";
import { confirmedTags, confirmedValue } from "./confirmed";
import type { Answer, ScoredField } from "./scoring";

const PAGE_SIZE = 100;
const TAG_HISTORY_LIMIT = 1000;

const { values } = parseArgs({
  options: { dataset: { type: "string" }, database: { type: "string" } },
});
const { dataset, database } = z.object({ dataset: z.string(), database: z.string() }).parse(values);

const databaseUrl = new URL(env.DATABASE_URL);
databaseUrl.pathname = `/${database}`;
const db = createDatabase(databaseUrl.toString());
const client = new LangfuseClient();

async function loadCatalog(organizationId: string) {
  const [types, paths, tags] = await Promise.all([
    getOrgDocumentTypes(db, { organizationId }),
    getOrgStoragePaths(db, { organizationId }),
    getOrgTags(db, { organizationId }),
  ]);
  return { types, paths, tags };
}

type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
type Document = Awaited<ReturnType<typeof getDocumentsForEvaluation>>[number];

// The fields a person confirmed. A value the classifier is never offered is left out: it could
// only ever be scored as a miss.
async function confirmedAnswer(doc: Document, catalog: Catalog): Promise<Answer> {
  const [sources, tagJournal, currentTags] = await Promise.all([
    getLatestFieldSources(db, { documentId: doc.id }),
    getDocumentFieldChanges(db, { documentId: doc.id, field: "tags", limit: TAG_HISTORY_LIMIT }),
    getTagsByDocumentIds(db, { documentIds: [doc.id] }),
  ]);
  const confirmed = (field: ScoredField, value: string | null) =>
    confirmedValue({
      value,
      source: sources.find((row) => row.field === field && !row.customPropertyDefinitionId)?.source,
    });
  const answer: Answer = {};

  const type = confirmed("documentType", doc.documentTypeId);
  if (type?.expected === null) {
    answer.documentType = null;
  } else if (type) {
    answer.documentType = catalog.types.find((t) => t.id === type.expected && t.aiEligible)?.name;
  }

  const path = confirmed("storagePath", doc.storagePathId);
  if (path?.expected === null) {
    answer.storagePath = null;
  } else if (path) {
    answer.storagePath = catalog.paths.find((p) => p.id === path.expected && p.aiEligible)?.path;
  }

  const date = confirmed("documentDate", doc.documentDate);
  if (date) {
    answer.documentDate = date.expected;
  }

  const tagIds = confirmedTags({
    currentTagIds: currentTags.map((tag) => tag.id),
    journal: tagJournal,
    eligibleTagIds: new Set(catalog.tags.filter((tag) => tag.aiEligible).map((tag) => tag.id)),
  });
  if (tagIds) {
    answer.tags = catalog.tags.filter((tag) => tagIds.has(tag.id)).map((tag) => tag.name);
  }

  return answer;
}

await client.api.datasets.create({ name: dataset });

let scanned = 0;
let uploaded = 0;
for (const { organizationId } of await getDocumentCountsByOrganization(db)) {
  const catalog = await loadCatalog(organizationId);
  const { candidates, reservedTagNames } = buildClassifyCatalog(catalog);

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const docs = await getDocumentsForEvaluation(db, { organizationId, limit: PAGE_SIZE, offset });
    if (docs.length === 0) {
      break;
    }

    for (const doc of docs) {
      scanned += 1;
      const expectedOutput = await confirmedAnswer(doc, catalog);
      if (Object.values(expectedOutput).every((value) => value === undefined)) {
        continue;
      }
      await client.api.datasetItems.create({
        datasetName: dataset,
        id: doc.id,
        input: {
          documentText: doc.ocrText,
          catalog: {
            documentTypes: candidates.documentTypes,
            storagePaths: candidates.storagePaths,
            tags: candidates.tags.map((tag) => tag.name),
            reservedTagNames,
          },
        },
        expectedOutput,
        metadata: { documentId: doc.id },
      });
      uploaded += 1;
    }
  }
}

console.log(`Scanned ${scanned} documents, uploaded ${uploaded} to "${dataset}".`);
process.exit(0);

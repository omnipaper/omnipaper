// Measures how well the classifier matches metadata a person confirmed. Read-only: it writes
// nothing to the database. Lives under tools/ so it is not part of the production image.
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { classifyDocument } from "@omnipaper/ai/classify";
import { buildClassifyCatalog } from "@omnipaper/ai/classify-catalog";
import { db } from "@omnipaper/database/client";
import { getDocumentFieldChanges, getLatestFieldSources } from "@omnipaper/database/field-changes";
import { getOrgDocumentTypes } from "@omnipaper/database/queries/document-types";
import {
  getDocumentCountsByOrganization,
  getDocumentsForEvaluation,
} from "@omnipaper/database/queries/documents";
import { getOrgStoragePaths } from "@omnipaper/database/queries/storage-paths";
import { getOrgTags, getTagsByDocumentIds } from "@omnipaper/database/queries/tags";
import { env } from "@omnipaper/env";
import { AI_MODEL_PROVIDERS, type AiModelProvider } from "@omnipaper/shared/ai-models";
import { normalizeStoragePath } from "@omnipaper/shared/storage-paths";
import { startTracing } from "@omnipaper/tracing/start";
import {
  confirmedTags,
  confirmedValue,
  type DocumentScore,
  formatSummary,
  SCORED_FIELDS,
  type ScoredField,
  scoreField,
  scoreTags,
  summarize,
} from "./scoring";

const PAGE_SIZE = 100;
// How far back to look for confirmed documents before giving up on reaching --limit.
const SCAN_PAGES = 30;
const TAG_HISTORY_LIMIT = 1000;
const CONCURRENCY = 3;
const FIELDS = {
  documentType: { mode: "apply" },
  storagePath: { mode: "apply", allowNew: false },
  tags: { mode: "apply", allowNew: false },
  documentDate: { mode: "apply" },
} as const;

type Expected = {
  documentId: string;
  ocrText: string;
  fields: Partial<Record<ScoredField, string | null>>;
  tags: Set<string> | null;
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const USAGE = `Usage, from tools/ai-eval (DATABASE_URL must point at a local copy of a database):
  bun run eval --dry-run                      list organizations
  bun run eval --org <id> --dry-run           count what can be scored, no model call
  EVAL_API_KEY=<key> bun run eval --org <id> --provider <name> --model <id> [--limit 50] [--out file.json]

  --provider  openai | anthropic | google | mistral
  --out       write per-document verdicts (document ids only) to a file

With LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY and LANGFUSE_BASE_URL set, every model call is
traced to Langfuse under the environment "eval". Traces contain the document text.`;

const { values: args } = parseArgs({
  options: {
    help: { type: "boolean", default: false },
    org: { type: "string" },
    limit: { type: "string", default: "50" },
    "dry-run": { type: "boolean", default: false },
    provider: { type: "string" },
    model: { type: "string" },
    out: { type: "string" },
  },
});

if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

if (!args.org) {
  const counts = await getDocumentCountsByOrganization(db);
  console.log("Pass --org <id>. Organizations with extracted documents:");
  for (const row of counts) {
    console.log(`  ${row.organizationId}  ${row.documents} documents`);
  }
  process.exit(args["dry-run"] ? 0 : 1);
}

const organizationId = args.org;
const limit = Number(args.limit);
if (!Number.isInteger(limit) || limit < 1) {
  fail("--limit must be a positive whole number");
}

const [types, paths, tags] = await Promise.all([
  getOrgDocumentTypes(db, { organizationId }),
  getOrgStoragePaths(db, { organizationId }),
  getOrgTags(db, { organizationId }),
]);
const eligible = {
  documentType: new Set(types.filter((t) => t.aiEligible).map((t) => t.id)),
  storagePath: new Set(paths.filter((p) => p.aiEligible).map((p) => p.id)),
  tags: new Set(tags.filter((t) => t.aiEligible).map((t) => t.id)),
};

// A value the classifier is never offered cannot be scored: it could only ever be a miss.
function judgeable(field: ScoredField, value: string | null): boolean {
  if (value === null || field === "documentDate") {
    return true;
  }
  return eligible[field].has(value);
}

async function collectExpected(): Promise<{ scanned: number; expected: Expected[] }> {
  const expected: Expected[] = [];
  let scanned = 0;

  for (let page = 0; page < SCAN_PAGES && expected.length < limit; page += 1) {
    const docs = await getDocumentsForEvaluation(db, {
      organizationId,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    });
    if (docs.length === 0) {
      break;
    }

    for (const doc of docs) {
      if (expected.length >= limit) {
        break;
      }
      scanned += 1;
      const [sources, tagJournal, currentTags] = await Promise.all([
        getLatestFieldSources(db, { documentId: doc.id }),
        getDocumentFieldChanges(db, {
          documentId: doc.id,
          field: "tags",
          limit: TAG_HISTORY_LIMIT,
        }),
        getTagsByDocumentIds(db, { documentIds: [doc.id] }),
      ]);
      const sourceOf = (field: ScoredField) =>
        sources.find((row) => row.field === field && row.customPropertyDefinitionId === null)
          ?.source;
      const current: Record<ScoredField, string | null> = {
        documentType: doc.documentTypeId,
        storagePath: doc.storagePathId,
        documentDate: doc.documentDate,
      };

      const fields: Expected["fields"] = {};
      for (const field of SCORED_FIELDS) {
        const confirmed = confirmedValue({ value: current[field], source: sourceOf(field) });
        if (confirmed && judgeable(field, confirmed.expected)) {
          fields[field] = confirmed.expected;
        }
      }
      const tagSet = confirmedTags({
        currentTagIds: currentTags.map((t) => t.id),
        journal: tagJournal,
        eligibleTagIds: eligible.tags,
      });

      if (Object.keys(fields).length > 0 || tagSet) {
        expected.push({ documentId: doc.id, ocrText: doc.ocrText ?? "", fields, tags: tagSet });
      }
    }
  }

  return { scanned, expected };
}

const { scanned, expected } = await collectExpected();

console.log(`Scanned ${scanned} documents, ${expected.length} have something a person confirmed.`);
for (const field of SCORED_FIELDS) {
  console.log(`  ${field}: ${expected.filter((doc) => field in doc.fields).length}`);
}
console.log(`  tags: ${expected.filter((doc) => doc.tags).length}`);

if (args["dry-run"] || expected.length === 0) {
  process.exit(0);
}

const provider: AiModelProvider =
  AI_MODEL_PROVIDERS.find((known) => known === args.provider) ??
  fail(`--provider must be one of: ${AI_MODEL_PROVIDERS.join(", ")}`);
const model = args.model ?? fail("--model is required, e.g. the model your instance uses");
const apiKey = process.env.EVAL_API_KEY ?? fail("Set EVAL_API_KEY to the provider's API key");

// Optional: the same Langfuse tracing production uses, labelled so eval runs stay apart.
const tracing = env.LANGFUSE_PUBLIC_KEY
  ? startTracing({
      publicKey: env.LANGFUSE_PUBLIC_KEY,
      secretKey: env.LANGFUSE_SECRET_KEY,
      baseUrl: env.LANGFUSE_BASE_URL,
      environment: "eval",
    })
  : null;
console.log(
  tracing ? 'Tracing to Langfuse, environment "eval".' : "Tracing off (no Langfuse key).",
);

const catalog = buildClassifyCatalog({ types, paths, tags });
const typeIdByName = new Map(types.map((t) => [t.name, t.id]));
const pathIdByPath = new Map(paths.map((p) => [p.path, p.id]));
const tagIdByName = new Map(tags.map((t) => [t.name.toLowerCase(), t.id]));
// An answer that names nothing in the catalog still has to count as an answer.
const unknown = (value: string) => `unknown:${value}`;

const usage = { inputTokens: 0, outputTokens: 0 };

async function scoreDocument(doc: Expected): Promise<DocumentScore> {
  try {
    const run = await classifyDocument({
      provider,
      model,
      apiKey,
      fields: FIELDS,
      ocrText: doc.ocrText,
      ...catalog,
    });
    usage.inputTokens += run.usage.inputTokens ?? 0;
    usage.outputTokens += run.usage.outputTokens ?? 0;

    const { result } = run;
    const path = result.storagePath ? normalizeStoragePath(result.storagePath) : null;
    const predicted: Record<ScoredField, string | null> = {
      documentType: result.documentType
        ? (typeIdByName.get(result.documentType) ?? unknown(result.documentType))
        : null,
      storagePath: path ? (pathIdByPath.get(path) ?? unknown(path)) : null,
      documentDate: result.documentDate ?? null,
    };

    const score: DocumentScore = { documentId: doc.documentId, fields: {} };
    for (const field of SCORED_FIELDS) {
      const want = doc.fields[field];
      if (want !== undefined) {
        score.fields[field] = scoreField(want, predicted[field]);
      }
    }
    if (doc.tags) {
      const predictedTags = new Set(
        (result.tags ?? []).map((name) => tagIdByName.get(name.toLowerCase()) ?? unknown(name)),
      );
      score.tags = scoreTags(doc.tags, predictedTags);
    }
    return score;
  } catch (err) {
    return {
      documentId: doc.documentId,
      fields: {},
      error: err instanceof Error ? err.name : "error",
    };
  }
}

const scores: DocumentScore[] = [];
const queue = [...expected];
let done = 0;
const worker = async () => {
  for (let doc = queue.shift(); doc; doc = queue.shift()) {
    scores.push(await scoreDocument(doc));
    done += 1;
    process.stderr.write(`\r${done}/${expected.length}`);
  }
};
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
process.stderr.write("\n");

const summary = summarize(scores);
console.log(`\nModel: ${provider} / ${model}`);
console.log(formatSummary(summary));
console.log(`\nTokens: ${usage.inputTokens} in, ${usage.outputTokens} out`);
if (summary.errors > 0) {
  const names = scores.flatMap((score) => (score.error ? [score.error] : []));
  console.log(`Failed calls: ${[...new Set(names)].join(", ")}`);
}

if (args.out) {
  // Document ids only, so a wrong answer can be looked up in the app without the file holding text.
  await writeFile(
    args.out,
    JSON.stringify(
      { ranAt: new Date().toISOString(), provider, model, usage, summary, documents: scores },
      null,
      2,
    ),
  );
  console.log(`Details written to ${args.out}`);
}
// Flushes the traces still queued; exiting first would drop them.
await tracing?.shutdown();
process.exit(0);

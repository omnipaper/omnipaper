import { classifyDocument } from "@omnipaper/ai/classify";
import { db } from "@omnipaper/database/client";
import {
  type FieldChangeInput,
  getDocumentFieldChanges,
  getLatestFieldSources,
  recordFieldChanges,
} from "@omnipaper/database/field-changes";
import {
  getDismissedSuggestions,
  type UpsertAiSuggestionInput,
  upsertAiSuggestion,
} from "@omnipaper/database/queries/ai-suggestions";
import {
  addPropertyOption,
  getDocumentPropertyValues,
  getOrgPropertyDefinitions,
  setDocumentPropertyValue,
} from "@omnipaper/database/queries/custom-properties";
import { getOrgDocumentTypes } from "@omnipaper/database/queries/document-types";
import { updateDocument } from "@omnipaper/database/queries/documents";
import { createStoragePath, getOrgStoragePaths } from "@omnipaper/database/queries/storage-paths";
import {
  addDocumentTag,
  createTag,
  getOrgTags,
  getTagsByDocumentIds,
} from "@omnipaper/database/queries/tags";
import { getAiRuntimeConfig } from "@omnipaper/settings/ai-settings";
import { withoutDismissed } from "@omnipaper/shared/ai-suggestion-values";
import { isValidStoragePath, normalizeStoragePath } from "@omnipaper/shared/storage-paths";
import type { AiAssignParams } from "@omnipaper/shared/workflows/ai-assign";
import {
  coerceCustomValue,
  customPropertyRegistry,
  propertyChangeSnapshot,
} from "../lib/custom-property-registry";
import { withAiRun } from "./ai-run";
import { aiMayWrite, tagIdsRemovedByHuman } from "./ai-write-policy";

const RUN_STATUS = { submitted: "succeeded", rejected: "partial", none: "no_result" } as const;

type Doc = {
  id: string;
  organizationId: string;
  title: string;
  ocrText: string | null;
  documentTypeId: string | null;
  storagePathId: string | null;
  documentDate: string | null;
};

// Enough to cover the whole tag journal of one document.
const TAG_HISTORY_LIMIT = 1000;

export async function runAiAssignMetadata(
  doc: Doc,
  config: AiAssignParams,
  options: { workflowRunId?: string } = {},
): Promise<{ ok: boolean; detail?: string }> {
  if (!doc.ocrText) {
    return { ok: false, detail: "document has no extracted text" };
  }

  const runtime = await getAiRuntimeConfig();
  if (!runtime.ok) {
    return { ok: false, detail: runtime.detail };
  }

  const customEntries = new Map((config.customFields ?? []).map((e) => [e.definitionId, e]));
  const [types, paths, tags] = await Promise.all([
    getOrgDocumentTypes(db, { organizationId: doc.organizationId }),
    getOrgStoragePaths(db, { organizationId: doc.organizationId }),
    getOrgTags(db, { organizationId: doc.organizationId }),
  ]);
  const customDefs =
    customEntries.size > 0
      ? (await getOrgPropertyDefinitions(db, { organizationId: doc.organizationId })).filter((d) =>
          customEntries.has(d.definition.id),
        )
      : [];

  const eligibleTypes = types.filter((t) => t.aiEligible);
  const eligiblePaths = paths.filter((p) => p.aiEligible);
  const eligibleTags = tags.filter((t) => t.aiEligible);
  const reservedTagNames = tags.filter((t) => !t.aiEligible).map((t) => t.name);

  const classifyInput = {
    ...runtime.config,
    fields: config,
    ocrText: doc.ocrText,
    reservedTagNames,
    candidates: {
      documentTypes: eligibleTypes.map((t) => ({ name: t.name, description: t.description })),
      storagePaths: eligiblePaths.map((p) => ({ path: p.path, description: p.description })),
      tags: eligibleTags.map((t) => ({ name: t.name })),
      customFields: customDefs.map((d) => ({
        name: d.definition.name,
        type: d.definition.type,
        description: d.definition.description,
        options: d.definition.type === "select" ? d.options.map((o) => o.label) : [],
        allowNew:
          d.definition.type === "select" && (customEntries.get(d.definition.id)?.allowNew ?? false),
      })),
    },
  };
  const { runId, value: classified } = await withAiRun(
    {
      organizationId: doc.organizationId,
      feature: "classify-document",
      documentId: doc.id,
      workflowRunId: options.workflowRunId,
      config: runtime.config,
    },
    async () => {
      const run = await classifyDocument(classifyInput);
      return {
        value: run,
        status: RUN_STATUS[run.outcome],
        result: run.result,
        usage: run.usage,
        steps: run.steps,
      };
    },
  );
  if (classified.outcome === "none") {
    return { ok: false, detail: "the model returned no metadata" };
  }
  const result = classified.result;

  const latestSources = await getLatestFieldSources(db, { documentId: doc.id });
  const sourceByField = new Map(
    latestSources
      .filter((row) => row.customPropertyDefinitionId === null)
      .map((row) => [row.field, row.source] as const),
  );
  const sourceByDefinition = new Map(
    latestSources.flatMap((row) =>
      row.customPropertyDefinitionId ? [[row.customPropertyDefinitionId, row.source] as const] : [],
    ),
  );
  const changes: FieldChangeInput[] = [];

  const dismissed = await getDismissedSuggestions(db, { documentId: doc.id });
  // Never re-proposes what the user already rejected for this field on this document.
  const suggest = async (input: Omit<UpsertAiSuggestionInput, "documentId">) => {
    const definitionId = input.customPropertyDefinitionId ?? null;
    const rejected = dismissed
      .filter((row) => row.field === input.field && row.customPropertyDefinitionId === definitionId)
      .map((row) => row.suggestedValue);
    const suggestedValue = withoutDismissed(input.suggestedValue, rejected);
    if (suggestedValue) {
      await upsertAiSuggestion(db, {
        ...input,
        documentId: doc.id,
        suggestedValue,
        aiRunId: runId,
      });
    }
  };

  if (config.documentType && result.documentType) {
    const match = types.find((t) => t.name === result.documentType);
    if (match) {
      if (config.documentType.mode === "apply") {
        if (
          aiMayWrite(Boolean(doc.documentTypeId), sourceByField.get("documentType")) &&
          doc.documentTypeId !== match.id
        ) {
          const prev = types.find((t) => t.id === doc.documentTypeId);
          await updateDocument(db, {
            organizationId: doc.organizationId,
            id: doc.id,
            documentTypeId: match.id,
          });
          changes.push({
            field: "documentType",
            oldValue: prev ? { id: prev.id, name: prev.name } : null,
            newValue: { id: match.id, name: match.name },
          });
        }
      } else if (doc.documentTypeId !== match.id) {
        await suggest({ field: "documentType", suggestedValue: { id: match.id } });
      }
    }
  }

  if (config.storagePath && result.storagePath) {
    const wanted = normalizeStoragePath(result.storagePath);
    const match = paths.find((p) => p.path === wanted);
    // A model-proposed path is only usable when allowNew is on and it passes the path rules.
    const canCreate = !match && config.storagePath.allowNew && isValidStoragePath(wanted);
    if (match || canCreate) {
      if (config.storagePath.mode === "apply") {
        if (aiMayWrite(Boolean(doc.storagePathId), sourceByField.get("storagePath"))) {
          const next =
            match ??
            (await createStoragePath(db, {
              organizationId: doc.organizationId,
              path: wanted,
              aiEligible: true,
            }));
          if (doc.storagePathId !== next.id) {
            const prev = paths.find((p) => p.id === doc.storagePathId);
            await updateDocument(db, {
              organizationId: doc.organizationId,
              id: doc.id,
              storagePathId: next.id,
            });
            changes.push({
              field: "storagePath",
              oldValue: prev ? { id: prev.id, name: prev.path } : null,
              newValue: { id: next.id, name: next.path },
            });
          }
        }
      } else if (!match || doc.storagePathId !== match.id) {
        await suggest({
          field: "storagePath",
          suggestedValue: match ? { id: match.id } : { value: wanted },
        });
      }
    }
  }

  if (config.tags && result.tags && result.tags.length > 0) {
    const byName = new Map(tags.map((t) => [t.name.toLowerCase(), t.id] as const));
    const tagHistory = await getDocumentFieldChanges(db, {
      documentId: doc.id,
      field: "tags",
      limit: TAG_HISTORY_LIMIT,
    });
    const removedByHuman = tagIdsRemovedByHuman(tagHistory.toReversed());
    const existingIds: string[] = [];
    const newNames: string[] = [];
    for (const name of result.tags) {
      const id = byName.get(name.toLowerCase());
      if (!id) {
        newNames.push(name);
      } else if (!removedByHuman.has(id)) {
        existingIds.push(id);
      }
    }

    const currentTagIds = new Set(
      (await getTagsByDocumentIds(db, { documentIds: [doc.id] })).map((t) => t.id),
    );
    if (config.tags.mode === "apply") {
      const tagById = new Map(tags.map((t) => [t.id, t] as const));
      for (const id of existingIds) {
        await addDocumentTag(db, { documentId: doc.id, tagId: id });
        if (!currentTagIds.has(id)) {
          const tag = tagById.get(id);
          changes.push({ field: "tags", newValue: { id, name: tag?.name ?? "" } });
        }
      }
      if (config.tags.allowNew) {
        for (const name of newNames) {
          const tag = await createTag(db, { organizationId: doc.organizationId, name });
          await addDocumentTag(db, { documentId: doc.id, tagId: tag.id });
          changes.push({ field: "tags", newValue: { id: tag.id, name: tag.name } });
        }
      }
    } else {
      const missingIds = existingIds.filter((id) => !currentTagIds.has(id));
      const suggestedNewNames = config.tags.allowNew ? newNames : [];
      if (missingIds.length > 0 || suggestedNewNames.length > 0) {
        await suggest({
          field: "tags",
          suggestedValue: { existingIds: missingIds, newNames: suggestedNewNames },
        });
      }
    }
  }

  if (config.title && result.title) {
    if (config.title.mode === "apply") {
      if (sourceByField.get("title") !== "human" && doc.title !== result.title) {
        await updateDocument(db, {
          organizationId: doc.organizationId,
          id: doc.id,
          title: result.title,
        });
        changes.push({
          field: "title",
          oldValue: { value: doc.title },
          newValue: { value: result.title },
        });
      }
    } else if (doc.title !== result.title) {
      await suggest({ field: "title", suggestedValue: { value: result.title } });
    }
  }

  if (config.documentDate && result.documentDate) {
    if (config.documentDate.mode === "apply") {
      if (
        aiMayWrite(Boolean(doc.documentDate), sourceByField.get("documentDate")) &&
        doc.documentDate !== result.documentDate
      ) {
        await updateDocument(db, {
          organizationId: doc.organizationId,
          id: doc.id,
          documentDate: result.documentDate,
        });
        changes.push({
          field: "documentDate",
          oldValue: doc.documentDate ? { value: doc.documentDate } : null,
          newValue: { value: result.documentDate },
        });
      }
    } else if (doc.documentDate !== result.documentDate) {
      await suggest({ field: "documentDate", suggestedValue: { value: result.documentDate } });
    }
  }

  if (customEntries.size > 0 && result.customFields) {
    const byName = new Map(customDefs.map((d) => [d.definition.name, d] as const));
    const propertyRows = await getDocumentPropertyValues(db, { documentId: doc.id });
    for (const entry of result.customFields) {
      const def = byName.get(entry.field);
      const cfg = def ? customEntries.get(def.definition.id) : undefined;
      const value = entry.value?.trim();
      if (!def || !cfg || !value) {
        continue;
      }
      const allowNew = def.definition.type === "select" && (cfg.allowNew ?? false);
      const prevRow = propertyRows.find((row) => row.definitionId === def.definition.id);
      const current = propertyChangeSnapshot(def.definition.type, def.options, prevRow);
      if (cfg.mode === "apply") {
        if (!aiMayWrite(current !== null, sourceByDefinition.get(def.definition.id))) {
          continue;
        }
        let createdOption: { id: string; label: string } | null = null;
        let columns = coerceCustomValue(def.definition.type, def.options, value);
        if (!columns && allowNew) {
          createdOption = await addPropertyOption(db, {
            definitionId: def.definition.id,
            label: value,
          });
          columns = customPropertyRegistry.select.toDb(createdOption.id);
        }
        if (columns) {
          const options = createdOption ? [...def.options, createdOption] : def.options;
          await setDocumentPropertyValue(db, {
            documentId: doc.id,
            definitionId: def.definition.id,
            values: columns,
          });
          changes.push({
            field: "customProperty",
            customPropertyDefinitionId: def.definition.id,
            oldValue: propertyChangeSnapshot(def.definition.type, options, prevRow),
            newValue: propertyChangeSnapshot(def.definition.type, options, columns),
          });
        }
      } else if (def.definition.type === "select") {
        const option = def.options.find((o) => o.label.toLowerCase() === value.toLowerCase());
        if (option) {
          if (option.id !== prevRow?.selectOptionId) {
            await suggest({
              field: "customProperty",
              customPropertyDefinitionId: def.definition.id,
              suggestedValue: { selectOptionId: option.id },
            });
          }
        } else if (allowNew) {
          await suggest({
            field: "customProperty",
            customPropertyDefinitionId: def.definition.id,
            suggestedValue: { newOptionLabel: value },
          });
        }
      } else {
        const coerced = coerceCustomValue(def.definition.type, def.options, value);
        const proposed = coerced
          ? propertyChangeSnapshot(def.definition.type, def.options, coerced)
          : null;
        const unchanged =
          proposed !== null &&
          current !== null &&
          "value" in proposed &&
          "value" in current &&
          proposed.value === current.value;
        if (!unchanged) {
          await suggest({
            field: "customProperty",
            customPropertyDefinitionId: def.definition.id,
            suggestedValue: { value },
          });
        }
      }
    }
  }

  if (changes.length > 0) {
    await recordFieldChanges(db, {
      documentId: doc.id,
      source: "ai",
      aiRunId: runId,
      workflowRunId: options.workflowRunId,
      changes,
    });
  }

  return { ok: true };
}

import { zValidator } from "@hono/zod-validator";
import { db } from "@omnipaper/database/client";
import {
  getPendingSuggestions,
  getSuggestionById,
  setSuggestionStatus,
} from "@omnipaper/database/queries/ai-suggestions";
import {
  addPropertyOption,
  clearDocumentPropertyValue,
  getDocumentPropertyValues,
  getOrgCustomPropertyTypes,
  getOrgPropertyDefinition,
  getOrgPropertyDefinitions,
} from "@omnipaper/database/queries/custom-properties";
import { getOrgDocumentType } from "@omnipaper/database/queries/document-types";
import {
  DEFAULT_PAGE_SIZE,
  deleteDocument,
  deleteDocuments,
  getDocumentActivity,
  getDocumentIds,
  getDocuments,
  getDocumentsForExport,
  getOrgDocument,
  getOrgDocumentStorageKeys,
  markDocumentOcrPending,
  updateDocumentOcrText,
} from "@omnipaper/database/queries/documents";
import {
  createStoragePath,
  getOrgStoragePath,
  getOrgStoragePaths,
} from "@omnipaper/database/queries/storage-paths";
import { createTag, getOrgTagsByIds, getTagsByDocumentIds } from "@omnipaper/database/queries/tags";
import { supportsMime } from "@omnipaper/ocr/resolve";
import { enqueue } from "@omnipaper/queue/producer";
import { getOcrSettings } from "@omnipaper/settings/ocr-settings";
import {
  decodeSort,
  filterStateSchema,
  isKnownFilterKey,
  sortStateSchema,
} from "@omnipaper/shared/document-filters";
import {
  describeAcceptedFormats,
  INLINE_IMAGE_MIME_TYPES,
  isUploadAllowed,
  MAX_UPLOAD_BYTES,
} from "@omnipaper/shared/formats";
import { isValidStoragePath, normalizeStoragePath } from "@omnipaper/shared/storage-paths";
import type { AiSuggestionValue } from "@omnipaper/shared/workflows/ai-assign";
import { Hono } from "hono";
import { z } from "zod";
import type { Variables } from "../context";
import {
  errors,
  onValidationError,
  PasswordProtectedPdfError,
  UnsupportedFileTypeError,
} from "../errors";
import {
  coerceCustomValue,
  customPropertyRegistry,
  type ValueColumns,
} from "../lib/custom-property-registry";
import {
  addDocumentTags,
  clearDocumentProperty,
  type DocumentFieldsTarget,
  replaceDocumentTags,
  setDocumentProperty,
  updateDocumentFields,
} from "../lib/document-metadata";
import { createDocumentsZipStream } from "../lib/export";
import { ingestDocument } from "../lib/ingest";
import { getStorageDriver } from "../lib/storage";
import { requireOrgPermission } from "../middleware";
import { shapeDocumentProperties } from "../serializers/custom-property";
import { toDocumentDetailDto, toDocumentListItemDto } from "../serializers/document";
import { toTagRefDto } from "../serializers/tag";

const uploadDocumentSchema = z.object({
  file: z.instanceof(File).refine((file) => file.size > 0, "A file is required"),
});

const listDocumentsQuerySchema = z.object({
  q: z.string().optional(),
  cursor: z.string().optional(),
  filters: z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (!raw) {
        return undefined;
      }
      try {
        const parsed = filterStateSchema.parse(JSON.parse(raw));
        const unknown = Object.keys(parsed).filter((key) => !isKnownFilterKey(key));
        if (unknown.length > 0) {
          ctx.addIssue({
            code: "custom",
            message: `Unknown filter key(s): ${unknown.join(", ")}`,
          });
          return z.NEVER;
        }
        return parsed;
      } catch {
        ctx.addIssue({ code: "custom", message: "Invalid filters" });
        return z.NEVER;
      }
    }),
  sort: z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (!raw) {
        return undefined;
      }
      const parsed = decodeSort(raw);
      if (!parsed) {
        ctx.addIssue({ code: "custom", message: "Invalid sort" });
        return z.NEVER;
      }
      return parsed;
    }),
});
const setDocumentTagsSchema = z.object({
  tagIds: z.array(z.string()).max(50),
});
const setPropertyValueSchema = z.object({
  value: z.unknown(),
});
const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  documentDate: z.iso.date().nullable().optional(),
  documentTypeId: z.string().min(1).nullable().optional(),
  storagePathId: z.string().min(1).nullable().optional(),
});
const updateOcrTextSchema = z.object({
  ocrText: z.string().max(1000000),
});
// Explicit ids only: deletion here is permanent (row plus stored objects, no trash), so the
// "all matching" shape that /export accepts is deliberately not offered.
const deleteDocumentsSchema = z.object({
  documents: z.array(z.string().min(1)).min(1),
});
const exportDocumentsSchema = z.union([
  z.object({ documents: z.array(z.string().min(1)).min(1) }),
  z.object({
    all: z.literal(true),
    q: z.string().optional(),
    filters: filterStateSchema.optional(),
    sort: sortStateSchema.optional(),
  }),
]);
async function applySuggestionValue({
  organizationId,
  doc,
  field,
  value,
  definitionId,
  userId,
}: {
  organizationId: string;
  doc: DocumentFieldsTarget;
  field: string;
  value: AiSuggestionValue;
  definitionId: string | null;
  userId: string | null;
}): Promise<void> {
  const documentId = doc.id;
  // The accept route resolves the suggestion itself, so these writes must not retire it.
  const write = { actor: { type: "human", userId } as const, keepSuggestions: true };

  if (field === "documentType" && "id" in value) {
    const result = await updateDocumentFields({
      ...write,
      organizationId,
      doc,
      values: { documentTypeId: value.id },
    });
    if (!result.ok) {
      throw errors.badRequest("invalid_document_type", "Document type no longer exists");
    }
  }

  if (field === "storagePath" && "id" in value) {
    const result = await updateDocumentFields({
      ...write,
      organizationId,
      doc,
      values: { storagePathId: value.id },
    });
    if (!result.ok) {
      throw errors.badRequest("invalid_storage_path", "Storage path no longer exists");
    }
  }

  if (field === "storagePath" && "value" in value) {
    const wanted = normalizeStoragePath(value.value);
    if (!isValidStoragePath(wanted)) {
      throw errors.badRequest("invalid_storage_path", "Proposed storage path is not valid");
    }
    // The path may have been created since the suggestion was made (another accept, manual add).
    const existing = (await getOrgStoragePaths(db, { organizationId })).find(
      (p) => p.path === wanted,
    );
    const next =
      existing ?? (await createStoragePath(db, { organizationId, path: wanted, aiEligible: true }));
    await updateDocumentFields({
      ...write,
      organizationId,
      doc,
      values: { storagePathId: next.id },
    });
  }

  if (field === "title" && "value" in value) {
    await updateDocumentFields({ ...write, organizationId, doc, values: { title: value.value } });
  }

  if (field === "documentDate" && "value" in value) {
    await updateDocumentFields({
      ...write,
      organizationId,
      doc,
      values: { documentDate: value.value },
    });
  }

  if (field === "tags" && "existingIds" in value) {
    const owned = value.existingIds.length
      ? await getOrgTagsByIds(db, { organizationId, ids: value.existingIds })
      : [];
    const created = [];
    for (const name of value.newNames) {
      created.push(await createTag(db, { organizationId, name }));
    }
    await addDocumentTags({ documentId, tags: [...owned, ...created], actor: write.actor });
  }

  if (field === "customProperty" && definitionId) {
    const found = await getOrgPropertyDefinition(db, { organizationId, id: definitionId });
    if (!found) {
      throw errors.badRequest("invalid_property", "Custom property no longer exists");
    }
    let columns: ValueColumns | null = null;
    if ("selectOptionId" in value) {
      if (!found.options.some((o) => o.id === value.selectOptionId)) {
        throw errors.badRequest("invalid_option", "Option no longer exists");
      }
      columns = customPropertyRegistry.select.toDb(value.selectOptionId);
    } else if ("newOptionLabel" in value) {
      // The option may have been created since the suggestion was made (another accept, manual add).
      const existing = found.options.find(
        (o) => o.label.toLowerCase() === value.newOptionLabel.toLowerCase(),
      );
      const option =
        existing ?? (await addPropertyOption(db, { definitionId, label: value.newOptionLabel }));
      columns = customPropertyRegistry.select.toDb(option.id);
    } else if ("value" in value) {
      columns = coerceCustomValue(found.definition.type, found.options, value.value);
    }
    if (columns) {
      // newOptionLabel may have added an option above.
      const refreshed = await getOrgPropertyDefinition(db, { organizationId, id: definitionId });
      await setDocumentProperty({
        ...write,
        documentId,
        definition: found.definition,
        options: refreshed?.options ?? found.options,
        columns,
      });
    }
  }
}

export const documentsRoutes = new Hono<{
  Variables: Variables;
}>()
  .post(
    "/",
    requireOrgPermission({ documents: ["create"] }),
    zValidator("form", uploadDocumentSchema, onValidationError),
    async (c) => {
      const user = c.get("user");
      if (!user) {
        throw errors.unauthorized();
      }
      const organizationId = c.get("organizationId");
      const driver = await getStorageDriver();
      if (!driver) {
        throw errors.badRequest("storage_not_configured", "Storage is not configured");
      }
      const { file } = c.req.valid("form");
      if (!isUploadAllowed({ filename: file.name, mimeType: file.type })) {
        throw errors.badRequest(
          "unsupported_file_type",
          `Unsupported file type. Accepted formats: ${describeAcceptedFormats()}.`,
        );
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        throw errors.badRequest(
          "file_too_large",
          `File exceeds the ${MAX_UPLOAD_BYTES / 1024 / 1024}MB upload limit`,
        );
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      try {
        const result = await ingestDocument({
          db,
          driver,
          organizationId,
          createdBy: user.id,
          bytes,
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
        });
        return c.json(result);
      } catch (err) {
        if (err instanceof PasswordProtectedPdfError) {
          throw errors.badRequest(
            "pdf_password_protected",
            "This PDF is password protected. Remove the password and upload it again.",
          );
        }
        if (err instanceof UnsupportedFileTypeError) {
          throw errors.badRequest(
            "unsupported_file_type",
            `File contents do not match an accepted format: ${describeAcceptedFormats()}.`,
          );
        }

        throw err;
      }
    },
  )
  .get("/", zValidator("query", listDocumentsQuerySchema, onValidationError), async (c) => {
    const organizationId = c.get("organizationId");
    const { q, cursor, filters, sort } = c.req.valid("query");
    const parsedOffset = cursor ? Number.parseInt(cursor, 10) : 0;
    const offset = Number.isFinite(parsedOffset) && parsedOffset > 0 ? parsedOffset : 0;
    const customPropertyTypes =
      filters && Object.keys(filters).some((key) => key.startsWith("cp:"))
        ? new Map(
            (await getOrgCustomPropertyTypes(db, { organizationId })).map(
              (d) => [d.id, d.type] as const,
            ),
          )
        : undefined;
    const rows = await getDocuments(db, {
      organizationId,
      query: q,
      filters,
      sort,
      customPropertyTypes,
      limit: DEFAULT_PAGE_SIZE,
      offset,
    });
    const tagRows = await getTagsByDocumentIds(db, { documentIds: rows.map((d) => d.id) });
    const tagsByDocument = new Map<string, ReturnType<typeof toTagRefDto>[]>();
    for (const row of tagRows) {
      const list = tagsByDocument.get(row.documentId) ?? [];
      list.push(toTagRefDto(row));
      tagsByDocument.set(row.documentId, list);
    }
    const documents = rows.map((d) => toDocumentListItemDto(d, tagsByDocument.get(d.id) ?? []));
    const nextCursor =
      rows.length === DEFAULT_PAGE_SIZE ? String(offset + DEFAULT_PAGE_SIZE) : null;
    return c.json({ documents, nextCursor });
  })
  .get("/ids", zValidator("query", listDocumentsQuerySchema, onValidationError), async (c) => {
    const organizationId = c.get("organizationId");
    const { q, filters, sort } = c.req.valid("query");
    const customPropertyTypes =
      filters && Object.keys(filters).some((key) => key.startsWith("cp:"))
        ? new Map(
            (await getOrgCustomPropertyTypes(db, { organizationId })).map(
              (d) => [d.id, d.type] as const,
            ),
          )
        : undefined;
    const ids = await getDocumentIds(db, {
      organizationId,
      query: q,
      filters,
      sort,
      customPropertyTypes,
    });
    return c.json({ ids });
  })
  .post("/export", zValidator("json", exportDocumentsSchema, onValidationError), async (c) => {
    const organizationId = c.get("organizationId");
    const body = c.req.valid("json");
    const driver = await getStorageDriver();
    if (!driver) {
      throw errors.badRequest("storage_not_configured", "Storage is not configured");
    }
    const customPropertyTypes =
      "all" in body && body.filters && Object.keys(body.filters).some((k) => k.startsWith("cp:"))
        ? new Map(
            (await getOrgCustomPropertyTypes(db, { organizationId })).map(
              (d) => [d.id, d.type] as const,
            ),
          )
        : undefined;
    const docs = await getDocumentsForExport(
      db,
      "documents" in body
        ? { organizationId, ids: body.documents }
        : {
            organizationId,
            query: body.q,
            filters: body.filters,
            sort: body.sort,
            customPropertyTypes,
          },
    );
    if (docs.length === 0) {
      throw errors.badRequest("no_documents", "No documents to export");
    }
    return new Response(createDocumentsZipStream({ driver, docs }), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="documents.zip"',
      },
    });
  })
  .post(
    "/delete",
    requireOrgPermission({ documents: ["delete"] }),
    zValidator("json", deleteDocumentsSchema, onValidationError),
    async (c) => {
      const organizationId = c.get("organizationId");
      const { documents: ids } = c.req.valid("json");
      const docs = await getOrgDocumentStorageKeys(db, { organizationId, ids });

      if (docs.length === 0) {
        throw errors.notFound("No documents found");
      }

      const driver = await getStorageDriver();

      // Objects first, rows second: a failed object delete leaves the row pointing at it so the
      // document is still listed and can be retried, whereas the reverse orphans bytes silently.
      if (driver) {
        for (const doc of docs) {
          await driver.deleteObject({ key: doc.storageKey });
          await driver.deleteObject({ key: `${doc.storageKey}.thumb.png` });
        }
      }

      await deleteDocuments(db, { organizationId, ids: docs.map((doc) => doc.id) });

      return c.json({ deleted: docs.length });
    },
  )
  .get("/:id", async (c) => {
    const organizationId = c.get("organizationId");
    const doc = await getOrgDocument(db, { organizationId, id: c.req.param("id") });
    if (!doc) {
      throw errors.notFound("Document not found");
    }
    const tagRows = await getTagsByDocumentIds(db, { documentIds: [doc.id] });
    const tags = tagRows.map(toTagRefDto);
    const definitions = await getOrgPropertyDefinitions(db, { organizationId });
    const valueRows = await getDocumentPropertyValues(db, { documentId: doc.id });
    const customProperties = shapeDocumentProperties(definitions, valueRows);
    const documentType = doc.documentTypeId
      ? await getOrgDocumentType(db, { organizationId, id: doc.documentTypeId })
      : null;
    const storagePath = doc.storagePathId
      ? await getOrgStoragePath(db, { organizationId, id: doc.storagePathId })
      : null;
    const { definitionId } = await getOcrSettings();
    const ocrSupported = supportsMime(definitionId, doc.mimeType);
    return c.json({
      document: toDocumentDetailDto({
        document: doc,
        tags,
        customProperties,
        documentType,
        storagePath,
        ocrSupported,
      }),
    });
  })
  .patch(
    "/:id",
    requireOrgPermission({ documents: ["update"] }),
    zValidator("json", updateDocumentSchema, onValidationError),
    async (c) => {
      const organizationId = c.get("organizationId");
      const id = c.req.param("id");
      const doc = await getOrgDocument(db, { organizationId, id });
      if (!doc) {
        throw errors.notFound("Document not found");
      }
      const result = await updateDocumentFields({
        organizationId,
        doc,
        values: c.req.valid("json"),
        actor: { type: "human", userId: c.get("user")?.id ?? null },
      });
      if (!result.ok) {
        throw result.code === "invalid_document_type"
          ? errors.badRequest(
              "invalid_document_type",
              "Document type does not belong to this organization",
            )
          : errors.badRequest(
              "invalid_storage_path",
              "Storage path does not belong to this organization",
            );
      }
      return c.json({ ok: true });
    },
  )
  .put(
    "/:id/ocr-text",
    requireOrgPermission({ documents: ["update"] }),
    zValidator("json", updateOcrTextSchema, onValidationError),
    async (c) => {
      const organizationId = c.get("organizationId");
      const id = c.req.param("id");
      const doc = await getOrgDocument(db, { organizationId, id });
      if (!doc) {
        throw errors.notFound("Document not found");
      }
      await updateDocumentOcrText(db, { organizationId, id, ocrText: c.req.valid("json").ocrText });
      return c.json({ ok: true });
    },
  )
  .get("/:id/download", async (c) => {
    const organizationId = c.get("organizationId");
    const doc = await getOrgDocument(db, { organizationId, id: c.req.param("id") });
    if (!doc) {
      throw errors.notFound("Document not found");
    }
    const driver = await getStorageDriver();
    if (!driver) {
      throw errors.badRequest("storage_not_configured", "Storage is not configured");
    }
    const { url } = await driver.createDownloadUrl({
      key: doc.storageKey,
      expiresInSeconds: 60 * 60,
    });
    return c.json({ downloadUrl: url });
  })
  .get("/:id/thumb", async (c) => {
    const organizationId = c.get("organizationId");
    const doc = await getOrgDocument(db, { organizationId, id: c.req.param("id") });
    if (!doc) {
      throw errors.notFound("Document not found");
    }
    const etag = `"${doc.sha256}-t1"`;
    const cacheControl = "private, max-age=86400";
    if (c.req.header("if-none-match") === etag) {
      return new Response(null, {
        status: 304,
        headers: { ETag: etag, "Cache-Control": cacheControl },
      });
    }
    const driver = await getStorageDriver();
    if (!driver) {
      throw errors.badRequest("storage_not_configured", "Storage is not configured");
    }
    // Only raster types from the allow-list are served as their own preview. The Content-Type comes
    // from that list, not from the stored object, and the sandbox CSP keeps anything that slips
    // through from running script on the app origin.
    const isInlineImage = INLINE_IMAGE_MIME_TYPES.has(doc.mimeType);
    const key = isInlineImage ? doc.storageKey : `${doc.storageKey}.thumb.png`;
    const object = await driver.getObject({ key });
    if (!object) {
      throw errors.notFound("Thumbnail not available");
    }
    return new Response(object.body, {
      status: 200,
      headers: {
        "Content-Type": isInlineImage ? doc.mimeType : "image/png",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": cacheControl,
        ETag: etag,
      },
    });
  })
  .get("/:id/activity", async (c) => {
    const organizationId = c.get("organizationId");
    const activities = await getDocumentActivity(db, {
      organizationId,
      documentId: c.req.param("id"),
    });
    return c.json({ activities });
  })
  .get("/:id/suggestions", async (c) => {
    const organizationId = c.get("organizationId");
    const documentId = c.req.param("id");
    if (!(await getOrgDocument(db, { organizationId, id: documentId }))) {
      throw errors.notFound("Document not found");
    }
    const suggestions = await getPendingSuggestions(db, { documentId });
    return c.json({ suggestions });
  })
  .post(
    "/:id/suggestions/:suggestionId/accept",
    requireOrgPermission({ documents: ["update"] }),
    async (c) => {
      const organizationId = c.get("organizationId");
      const documentId = c.req.param("id");
      const suggestionId = c.req.param("suggestionId");
      const doc = await getOrgDocument(db, { organizationId, id: documentId });
      if (!doc) {
        throw errors.notFound("Document not found");
      }
      const suggestion = await getSuggestionById(db, { id: suggestionId, documentId });
      if (!suggestion) {
        throw errors.notFound("Suggestion not found");
      }
      await applySuggestionValue({
        organizationId,
        doc,
        field: suggestion.field,
        value: suggestion.suggestedValue,
        definitionId: suggestion.customPropertyDefinitionId,
        userId: c.get("user")?.id ?? null,
      });
      await setSuggestionStatus(db, {
        id: suggestionId,
        documentId,
        status: "accepted",
        resolvedBy: c.get("user")?.id ?? null,
      });
      return c.json({ ok: true });
    },
  )
  .post(
    "/:id/suggestions/:suggestionId/dismiss",
    requireOrgPermission({ documents: ["update"] }),
    async (c) => {
      const organizationId = c.get("organizationId");
      const documentId = c.req.param("id");
      if (!(await getOrgDocument(db, { organizationId, id: documentId }))) {
        throw errors.notFound("Document not found");
      }
      await setSuggestionStatus(db, {
        id: c.req.param("suggestionId"),
        documentId,
        status: "dismissed",
        resolvedBy: c.get("user")?.id ?? null,
      });
      return c.json({ ok: true });
    },
  )
  .put(
    "/:id/tags",
    requireOrgPermission({ documents: ["update"] }),
    zValidator("json", setDocumentTagsSchema, onValidationError),
    async (c) => {
      const organizationId = c.get("organizationId");
      const documentId = c.req.param("id");
      const doc = await getOrgDocument(db, { organizationId, id: documentId });
      if (!doc) {
        throw errors.notFound("Document not found");
      }
      const tagIds = [...new Set(c.req.valid("json").tagIds)];
      const owned =
        tagIds.length > 0 ? await getOrgTagsByIds(db, { organizationId, ids: tagIds }) : [];
      if (owned.length !== tagIds.length) {
        throw errors.badRequest(
          "invalid_tags",
          "One or more tags do not belong to this organization",
        );
      }
      await replaceDocumentTags({
        documentId,
        tags: owned,
        actor: { type: "human", userId: c.get("user")?.id ?? null },
      });
      const tagRows = await getTagsByDocumentIds(db, { documentIds: [documentId] });
      return c.json({ tags: tagRows.map(toTagRefDto) });
    },
  )
  .put(
    "/:id/custom-properties/:definitionId",
    requireOrgPermission({ documents: ["update"] }),
    zValidator("json", setPropertyValueSchema, onValidationError),
    async (c) => {
      const organizationId = c.get("organizationId");
      const documentId = c.req.param("id");
      const definitionId = c.req.param("definitionId");
      const doc = await getOrgDocument(db, { organizationId, id: documentId });
      if (!doc) {
        throw errors.notFound("Document not found");
      }
      const found = await getOrgPropertyDefinition(db, { organizationId, id: definitionId });
      if (!found) {
        throw errors.notFound("Property not found");
      }
      const definition = customPropertyRegistry[found.definition.type];
      const parsed = definition.inputSchema.safeParse(c.req.valid("json").value);
      if (!parsed.success) {
        throw errors.badRequest(
          "invalid_value",
          parsed.error.issues[0]?.message ?? "Invalid value",
        );
      }
      if (definition.hasOptions && !found.options.some((o) => o.id === parsed.data)) {
        throw errors.badRequest("invalid_option", "Option does not belong to this property");
      }
      await setDocumentProperty({
        documentId,
        definition: found.definition,
        options: found.options,
        columns: definition.toDb(parsed.data),
        actor: { type: "human", userId: c.get("user")?.id ?? null },
      });
      return c.json({ ok: true });
    },
  )
  .delete(
    "/:id/custom-properties/:definitionId",
    requireOrgPermission({ documents: ["update"] }),
    async (c) => {
      const organizationId = c.get("organizationId");
      const documentId = c.req.param("id");
      const definitionId = c.req.param("definitionId");
      const doc = await getOrgDocument(db, { organizationId, id: documentId });
      if (!doc) {
        throw errors.notFound("Document not found");
      }
      const found = await getOrgPropertyDefinition(db, { organizationId, id: definitionId });
      if (found) {
        await clearDocumentProperty({
          documentId,
          definition: found.definition,
          options: found.options,
          actor: { type: "human", userId: c.get("user")?.id ?? null },
        });
      } else {
        // The definition is gone, so there is nothing to describe in the journal.
        await clearDocumentPropertyValue(db, { documentId, definitionId });
      }
      return c.json({ ok: true });
    },
  )
  .delete("/:id", requireOrgPermission({ documents: ["delete"] }), async (c) => {
    const organizationId = c.get("organizationId");
    const doc = await getOrgDocument(db, { organizationId, id: c.req.param("id") });
    if (!doc) {
      throw errors.notFound("Document not found");
    }
    const driver = await getStorageDriver();
    if (driver) {
      await driver.deleteObject({ key: doc.storageKey });
      await driver.deleteObject({ key: `${doc.storageKey}.thumb.png` });
    }
    await deleteDocument(db, { id: doc.id });
    return c.json({ ok: true });
  })
  .post("/:id/process", requireOrgPermission({ documents: ["update"] }), async (c) => {
    const organizationId = c.get("organizationId");
    const doc = await getOrgDocument(db, { organizationId, id: c.req.param("id") });
    if (!doc) {
      throw errors.notFound("Document not found");
    }
    const { definitionId } = await getOcrSettings();
    if (!supportsMime(definitionId, doc.mimeType)) {
      throw errors.badRequest(
        "ocr_unsupported",
        "The configured OCR engine can't process this file type",
      );
    }
    await markDocumentOcrPending(db, { id: doc.id });
    await enqueue("ocr-extract", { documentId: doc.id });
    return c.json({ ok: true });
  });

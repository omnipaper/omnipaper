import { jsonSchema } from "ai";
import { z } from "zod";
import type { ClassifyInput, ClassifyResult } from "./types";

const TITLE_MAX = 200;
// Providers cap how many enum values one schema may hold; longer lists are checked after the call.
const MAX_ENUM_OPTIONS = 250;

function oneOf(names: string[]) {
  return names.length <= MAX_ENUM_OPTIONS ? z.enum(names as [string, ...string[]]) : z.string();
}

// Descriptions travel with the JSON schema to every provider, so they tell the model what each field means.
function metadataSchema(input: ClassifyInput) {
  const { fields, candidates } = input;
  const shape: Record<string, z.ZodType> = {};

  if (fields.documentType && candidates.documentTypes.length > 0) {
    shape.documentType = oneOf(candidates.documentTypes.map((t) => t.name))
      .nullable()
      .describe("The one name from <document_types> that fits, or null.");
  }
  if (fields.storagePath?.allowNew) {
    shape.storagePath = z
      .string()
      .nullable()
      .describe(
        candidates.storagePaths.length > 0
          ? "The one path from <storage_paths> that fits. If none fits, a new path built the same way as the listed ones, or null."
          : "A short folder path for the document, or null.",
      );
  } else if (fields.storagePath && candidates.storagePaths.length > 0) {
    shape.storagePath = oneOf(candidates.storagePaths.map((p) => p.path))
      .nullable()
      .describe("The one path from <storage_paths> that fits, or null.");
  }
  if (fields.tags?.allowNew) {
    const excluded =
      input.reservedTagNames.length > 0
        ? " Never use or recreate a name from <excluded_tags>."
        : "";
    shape.tags = z
      .array(z.string())
      .describe(
        `Every name from <tags> that fits: none, one or several. Add a new tag only when no existing one covers something important about the document.${excluded}`,
      );
  } else if (fields.tags && candidates.tags.length > 0) {
    shape.tags = z
      .array(oneOf(candidates.tags.map((t) => t.name)))
      .describe("Every name from <tags> that fits: none, one or several.");
  }
  if (fields.documentDate) {
    shape.documentDate = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .describe(
        "The date the document was issued, written or signed, as YYYY-MM-DD. For an invoice that is the issue date, not the due date or the payment date. Null when the text has no such date.",
      );
  }
  if (fields.title) {
    shape.title = z
      .string()
      .nullable()
      .describe("A short human-readable title, in the language of the document.");
  }
  if (fields.customFields && candidates.customFields.length > 0) {
    shape.customFields = z
      .array(
        z.object({
          field: oneOf(candidates.customFields.map((c) => c.name)).describe(
            "A field name from <custom_fields>.",
          ),
          value: z
            .string()
            .nullable()
            .describe("The value as text; for a select field one of its options."),
        }),
      )
      .describe(
        "One entry per field from <custom_fields> whose value the text states. Leave out fields the text says nothing about.",
      );
  }

  return z.object(shape);
}

// Providers can return a listed name with different capitalization and report no error:
// https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting#an-enum-value-has-different-capitalization
function restoreCatalogNames(input: ClassifyInput, raw: unknown) {
  if (typeof raw !== "object" || raw === null) {
    return raw;
  }
  const { candidates } = input;
  const answer = raw as ClassifyResult;
  const restore = (names: string[], value: string | null | undefined) =>
    names.find((name) => name.toLowerCase() === value?.toLowerCase()) ?? value;
  const fieldNames = candidates.customFields.map((c) => c.name);

  return {
    ...answer,
    documentType: restore(
      candidates.documentTypes.map((t) => t.name),
      answer.documentType,
    ),
    storagePath: restore(
      candidates.storagePaths.map((p) => p.path),
      answer.storagePath,
    ),
    tags: answer.tags?.map(
      (tag) =>
        restore(
          candidates.tags.map((t) => t.name),
          tag,
        ) ?? tag,
    ),
    customFields: answer.customFields?.map((entry) => {
      const field = restore(fieldNames, entry.field) ?? entry.field;
      const options = candidates.customFields.find((c) => c.name === field)?.options ?? [];
      return { field, value: restore(options, entry.value) ?? null };
    }),
  };
}

export function metadataOutput(input: ClassifyInput) {
  const schema = metadataSchema(input);
  const { $schema: _, ...definition } = z.toJSONSchema(schema);

  return {
    fields: Object.keys(schema.shape),
    definition,
    schema: jsonSchema<ClassifyResult>(definition, {
      validate: (raw) => {
        const parsed = schema.safeParse(restoreCatalogNames(input, raw));
        return parsed.success
          ? { success: true, value: parsed.data }
          : { success: false, error: parsed.error };
      },
    }),
  };
}

export function normalizeMetadata(input: ClassifyInput, raw: ClassifyResult): ClassifyResult {
  const { fields, candidates } = input;
  const out: ClassifyResult = {};

  if (fields.documentType) {
    out.documentType = raw.documentType ?? null;
  }
  if (fields.storagePath) {
    out.storagePath = raw.storagePath ?? null;
  }
  if (fields.tags) {
    const seen = new Set<string>();
    const reserved = new Set(input.reservedTagNames.map((n) => n.toLowerCase()));
    out.tags = (raw.tags ?? [])
      .map((name) => name.trim())
      .filter((name) => {
        const key = name.toLowerCase();
        if (!name || seen.has(key) || reserved.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
  }
  if (fields.documentDate) {
    out.documentDate = raw.documentDate ?? null;
  }
  if (fields.title) {
    const value = raw.title?.trim();
    out.title = value ? value.slice(0, TITLE_MAX) : null;
  }
  if (fields.customFields) {
    const byName = new Map(candidates.customFields.map((c) => [c.name, c]));
    out.customFields = (raw.customFields ?? []).filter((entry) => {
      const field = byName.get(entry.field);
      if (!field || entry.value == null) {
        return false;
      }
      return field.type !== "select" || field.allowNew || field.options.includes(entry.value);
    });
  }

  return out;
}

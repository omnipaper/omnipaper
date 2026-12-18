import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { user } from "../auth-schema";
import type { Database } from "../client";
import { aiSuggestions, type NewAiSuggestion } from "../schema";

export type UpsertAiSuggestionInput = {
  documentId: string;
  field: NewAiSuggestion["field"];
  customPropertyDefinitionId?: string | null;
  suggestedValue: NewAiSuggestion["suggestedValue"];
  aiRunId?: string | null;
};

export type GetPendingSuggestionsParams = {
  documentId: string;
};

export type GetSuggestionByIdParams = {
  id: string;
  documentId: string;
};

export type SetSuggestionStatusInput = {
  documentId: string;
  id: string;
  status: "accepted" | "dismissed";
  resolvedBy?: string | null;
};

export type SupersedeSuggestionsForFieldInput = {
  documentId: string;
  field: NewAiSuggestion["field"];
  customPropertyDefinitionId?: string | null;
  resolvedBy?: string | null;
};

// One pending suggestion per (document, field, customPropertyDefinitionId): a re-run replaces it.
// Resolved rows are kept as history. The conflict predicates repeat the partial unique indexes.
export async function upsertAiSuggestion(db: Database, input: UpsertAiSuggestionInput) {
  const customPropertyDefinitionId = input.customPropertyDefinitionId ?? null;
  const values = {
    documentId: input.documentId,
    field: input.field,
    customPropertyDefinitionId,
    suggestedValue: input.suggestedValue,
    status: "pending" as const,
    aiRunId: input.aiRunId ?? null,
  };
  const set = {
    suggestedValue: input.suggestedValue,
    status: "pending" as const,
    aiRunId: input.aiRunId ?? null,
    createdAt: new Date(),
  };

  const [suggestion] =
    customPropertyDefinitionId === null
      ? await db
          .insert(aiSuggestions)
          .values(values)
          .onConflictDoUpdate({
            target: [aiSuggestions.documentId, aiSuggestions.field],
            targetWhere: sql`${aiSuggestions.customPropertyDefinitionId} is null and ${aiSuggestions.status} = 'pending'`,
            set,
          })
          .returning()
      : await db
          .insert(aiSuggestions)
          .values(values)
          .onConflictDoUpdate({
            target: [
              aiSuggestions.documentId,
              aiSuggestions.field,
              aiSuggestions.customPropertyDefinitionId,
            ],
            targetWhere: sql`${aiSuggestions.customPropertyDefinitionId} is not null and ${aiSuggestions.status} = 'pending'`,
            set,
          })
          .returning();

  return suggestion;
}

export async function getDocumentSuggestions(
  db: Database,
  params: { documentId: string; field?: NewAiSuggestion["field"] },
) {
  return db
    .select({
      field: aiSuggestions.field,
      customPropertyDefinitionId: aiSuggestions.customPropertyDefinitionId,
      suggestedValue: aiSuggestions.suggestedValue,
      status: aiSuggestions.status,
      createdAt: aiSuggestions.createdAt,
      resolvedAt: aiSuggestions.resolvedAt,
      resolvedByName: user.name,
    })
    .from(aiSuggestions)
    .leftJoin(user, eq(aiSuggestions.resolvedBy, user.id))
    .where(
      and(
        eq(aiSuggestions.documentId, params.documentId),
        params.field ? eq(aiSuggestions.field, params.field) : undefined,
      ),
    )
    .orderBy(desc(aiSuggestions.createdAt));
}

export async function getPendingSuggestions(db: Database, params: GetPendingSuggestionsParams) {
  return db
    .select()
    .from(aiSuggestions)
    .where(
      and(eq(aiSuggestions.documentId, params.documentId), eq(aiSuggestions.status, "pending")),
    );
}

export async function getDismissedSuggestions(db: Database, params: { documentId: string }) {
  return db
    .select({
      field: aiSuggestions.field,
      customPropertyDefinitionId: aiSuggestions.customPropertyDefinitionId,
      suggestedValue: aiSuggestions.suggestedValue,
    })
    .from(aiSuggestions)
    .where(
      and(eq(aiSuggestions.documentId, params.documentId), eq(aiSuggestions.status, "dismissed")),
    );
}

export async function getSuggestionById(db: Database, params: GetSuggestionByIdParams) {
  const [suggestion] = await db
    .select()
    .from(aiSuggestions)
    .where(and(eq(aiSuggestions.id, params.id), eq(aiSuggestions.documentId, params.documentId)))
    .limit(1);

  return suggestion;
}

export async function setSuggestionStatus(db: Database, input: SetSuggestionStatusInput) {
  const [suggestion] = await db
    .update(aiSuggestions)
    .set({ status: input.status, resolvedBy: input.resolvedBy ?? null, resolvedAt: new Date() })
    .where(
      and(
        eq(aiSuggestions.id, input.id),
        eq(aiSuggestions.documentId, input.documentId),
        eq(aiSuggestions.status, "pending"),
      ),
    )
    .returning();

  return suggestion;
}

// A manual edit to a field retires any pending suggestion for it, so the chip stops showing.
// Not a rejection: the user may never have looked at the suggestion.
export async function supersedeSuggestionsForField(
  db: Database,
  params: SupersedeSuggestionsForFieldInput,
) {
  const defId = params.customPropertyDefinitionId;
  await db
    .update(aiSuggestions)
    .set({ status: "superseded", resolvedBy: params.resolvedBy ?? null, resolvedAt: new Date() })
    .where(
      and(
        eq(aiSuggestions.documentId, params.documentId),
        eq(aiSuggestions.field, params.field),
        defId === undefined
          ? undefined
          : defId === null
            ? isNull(aiSuggestions.customPropertyDefinitionId)
            : eq(aiSuggestions.customPropertyDefinitionId, defId),
        eq(aiSuggestions.status, "pending"),
      ),
    );
}

import { and, desc, eq } from "drizzle-orm";
import type { Database } from "../client";
import {
  type EmailIngestAccount,
  type EmailIngestProcessedRow,
  emailIngestAccounts,
  emailIngestProcessed,
  type NewEmailIngestProcessed,
} from "../schema";

export type CreateEmailIngestAccountInput = {
  organizationId: string;
  createdBy: string | null;
  label: string;
  host: string;
  port: number;
  security: "ssl" | "starttls" | "none";
  username: string;
  passwordEncrypted: string;
  folder: string;
  allowedSenders: string[];
  filenameGlob?: string | null;
  postAction: "mark_seen" | "delete" | "none";
  enabled: boolean;
};

export type UpdateEmailIngestAccountInput = {
  organizationId: string;
  id: string;
  label?: string;
  host?: string;
  port?: number;
  security?: "ssl" | "starttls" | "none";
  username?: string;
  passwordEncrypted?: string;
  folder?: string;
  allowedSenders?: string[];
  filenameGlob?: string | null;
  postAction?: "mark_seen" | "delete" | "none";
  enabled?: boolean;
};

export async function getOrgEmailIngestAccounts(
  db: Database,
  params: { organizationId: string },
): Promise<EmailIngestAccount[]> {
  return db
    .select()
    .from(emailIngestAccounts)
    .where(eq(emailIngestAccounts.organizationId, params.organizationId))
    .orderBy(emailIngestAccounts.createdAt);
}

export async function getOrgEmailIngestAccount(
  db: Database,
  params: { organizationId: string; id: string },
): Promise<EmailIngestAccount | undefined> {
  const [account] = await db
    .select()
    .from(emailIngestAccounts)
    .where(
      and(
        eq(emailIngestAccounts.organizationId, params.organizationId),
        eq(emailIngestAccounts.id, params.id),
      ),
    )
    .limit(1);

  return account;
}

export async function getEmailIngestAccountById(
  db: Database,
  params: { id: string },
): Promise<EmailIngestAccount | undefined> {
  const [account] = await db
    .select()
    .from(emailIngestAccounts)
    .where(eq(emailIngestAccounts.id, params.id))
    .limit(1);

  return account;
}

export async function getEnabledEmailIngestAccountIds(db: Database): Promise<string[]> {
  const rows = await db
    .select({ id: emailIngestAccounts.id })
    .from(emailIngestAccounts)
    .where(eq(emailIngestAccounts.enabled, true));

  return rows.map((row) => row.id);
}

export async function createEmailIngestAccount(
  db: Database,
  input: CreateEmailIngestAccountInput,
): Promise<EmailIngestAccount> {
  const [account] = await db.insert(emailIngestAccounts).values(input).returning();

  if (!account) {
    throw new Error("Failed to create email ingest account");
  }

  return account;
}

export async function updateEmailIngestAccount(
  db: Database,
  input: UpdateEmailIngestAccountInput,
): Promise<EmailIngestAccount | undefined> {
  const { organizationId, id, ...patch } = input;

  const [account] = await db
    .update(emailIngestAccounts)
    .set(patch)
    .where(
      and(eq(emailIngestAccounts.organizationId, organizationId), eq(emailIngestAccounts.id, id)),
    )
    .returning();

  return account;
}

export async function deleteEmailIngestAccount(
  db: Database,
  params: { organizationId: string; id: string },
): Promise<void> {
  await db
    .delete(emailIngestAccounts)
    .where(
      and(
        eq(emailIngestAccounts.organizationId, params.organizationId),
        eq(emailIngestAccounts.id, params.id),
      ),
    );
}

export async function setEmailIngestAccountPollResult(
  db: Database,
  params: { id: string; status: string; error?: string | null },
): Promise<void> {
  await db
    .update(emailIngestAccounts)
    .set({ lastPolledAt: new Date(), lastStatus: params.status, lastError: params.error ?? null })
    .where(eq(emailIngestAccounts.id, params.id));
}

export async function getProcessedMessage(
  db: Database,
  params: { accountId: string; messageId: string },
): Promise<{ status: EmailIngestProcessedRow["status"]; attempts: number } | undefined> {
  const [row] = await db
    .select({ status: emailIngestProcessed.status, attempts: emailIngestProcessed.attempts })
    .from(emailIngestProcessed)
    .where(
      and(
        eq(emailIngestProcessed.accountId, params.accountId),
        eq(emailIngestProcessed.messageId, params.messageId),
      ),
    )
    .limit(1);

  return row;
}

export async function recordProcessedMessage(
  db: Database,
  input: NewEmailIngestProcessed,
): Promise<void> {
  // A mail that was "retrying" already has a row, so a later attempt overwrites it.
  await db
    .insert(emailIngestProcessed)
    .values(input)
    .onConflictDoUpdate({
      target: [emailIngestProcessed.accountId, emailIngestProcessed.messageId],
      set: {
        status: input.status,
        error: input.error ?? null,
        documentIds: input.documentIds ?? [],
        attempts: input.attempts ?? 1,
        processedAt: new Date(),
      },
    });
}

export async function getRecentProcessedMessages(
  db: Database,
  params: { accountId: string; limit?: number },
) {
  return db
    .select()
    .from(emailIngestProcessed)
    .where(eq(emailIngestProcessed.accountId, params.accountId))
    .orderBy(desc(emailIngestProcessed.processedAt))
    .limit(params.limit ?? 50);
}

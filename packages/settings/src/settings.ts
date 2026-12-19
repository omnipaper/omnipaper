import { db } from "@omnipaper/database/client";
import {
  deleteSettingRow,
  getSettingRow,
  upsertSettingRow,
} from "@omnipaper/database/queries/settings";
import { decryptSecret, encryptSecret } from "./crypto";

// Per-process cache: with several API instances, a write reaches the others within TTL_MS.
const TTL_MS = 30_000;

type Entry = { value: string | null; at: number };

const UNDECRYPTABLE_SETTING = "UndecryptableSettingError";

// A secret saved under a different ENCRYPTION_KEY fails GCM authentication. Named so callers can
// tell it apart from a database error and ask the admin to enter the secret again.
function decryptStoredSecret(key: string, encoded: string): string {
  try {
    return decryptSecret(encoded);
  } catch (cause) {
    throw Object.assign(
      new Error(`Setting "${key}" can't be decrypted with the current ENCRYPTION_KEY`, { cause }),
      { name: UNDECRYPTABLE_SETTING },
    );
  }
}

export function isUndecryptableSettingError(error: unknown): boolean {
  return error instanceof Error && error.name === UNDECRYPTABLE_SETTING;
}

const cache = new Map<string, Entry>();

export async function getSetting(key: string): Promise<string | null> {
  const hit = cache.get(key);

  if (hit && Date.now() - hit.at < TTL_MS) {
    return hit.value;
  }

  const row = await getSettingRow(db, { key });
  // Absent keys are cached too: engine-dependent fields like region/endpoint are legitimately unset,
  // and without this they would miss on every read.
  const value = row ? (row.encrypted ? decryptStoredSecret(key, row.value) : row.value) : null;

  cache.set(key, { value, at: Date.now() });

  return value;
}

export async function setSetting(args: {
  key: string;
  value: string;
  secret?: boolean;
}): Promise<void> {
  const { key, value, secret = false } = args;
  const stored = secret ? encryptSecret(value) : value;

  await upsertSettingRow(db, { key, value: stored, encrypted: secret });
  cache.delete(key);
}

export async function deleteSetting(key: string): Promise<void> {
  await deleteSettingRow(db, { key });
  cache.delete(key);
}

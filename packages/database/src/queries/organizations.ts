import { organization } from "../auth-schema";
import type { Database } from "../client";

export async function getOrganizationIds(db: Database) {
  const rows = await db.select({ id: organization.id }).from(organization);

  return rows.map((row) => row.id);
}

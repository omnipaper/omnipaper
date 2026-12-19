import { env } from "@omnipaper/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as authSchema from "./auth-schema";
import * as schema from "./schema";

export function createDatabase(connectionString: string) {
  return drizzle(new Pool({ connectionString }), { schema: { ...schema, ...authSchema } });
}

export const db = createDatabase(env.DATABASE_URL);

export type Database = typeof db;

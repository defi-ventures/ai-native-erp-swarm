import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../db/schema/core";

const connectionString = process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/ai_erp";

const pool = new Pool({
  connectionString,
});

export const db = drizzle(pool, { schema });
export type DbClient = typeof db;

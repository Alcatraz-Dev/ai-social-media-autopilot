import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import * as schema from "@/db/schema";

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  console.warn(
    "[SchedulAl] DATABASE_URL is not set. Database-backed pages will fail until it is configured.",
  );
}

/**
 * `pg` is what Neon recommends on Vercel: a TCP pool that Fluid compute reuses
 * across invocations. `attachDatabasePool` lets the runtime drain it when the
 * instance is frozen. A placeholder keeps module imports safe during builds;
 * any query throws a clear connection error instead of crashing the graph.
 */
const pool = new Pool({
  connectionString:
    databaseUrl || "postgresql://placeholder:placeholder@127.0.0.1:1/placeholder",
  max: 5,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 10_000,
});

pool.on("error", (error) => {
  console.error("[SchedulAl] Idle Postgres client error:", error.message);
});

if (process.env.VERCEL) {
  attachDatabasePool(pool);
}

export const db = drizzle({ client: pool, schema });
export { pool };
export * from "@/db/schema";

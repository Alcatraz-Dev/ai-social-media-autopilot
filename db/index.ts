import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  console.warn(
    "[socialiq] DATABASE_URL is not set. Database-backed pages will fail until it is configured.",
  );
}

// A placeholder keeps module imports safe during builds; any query will throw a
// clear connection error instead of crashing the module graph.
const client = postgres(databaseUrl || "postgresql://placeholder:placeholder@127.0.0.1:1/placeholder", {
  prepare: false,
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
});

export const db = drizzle({ client, schema });
export * from "@/db/schema";

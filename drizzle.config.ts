import { defineConfig } from 'drizzle-kit';

// CloudHike puts the app behind a PgBouncer transaction pooler. DDL and advisory
// locks need a session, so migrations use DIRECT_URL and only fall back to
// DATABASE_URL when the database is not pooled.
const migrationUrl = process.env.DIRECT_URL?.trim() || process.env.DATABASE_URL?.trim();

if (!migrationUrl) {
  throw new Error('Set DIRECT_URL (preferred on CloudHike) or DATABASE_URL before running drizzle-kit.');
}

export default defineConfig({
  schema: './db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: migrationUrl,
  },
  tablesFilter: ['!pg_stat_monitor*', '!pg_stat_statements*'],
});

import { defineConfig } from 'drizzle-kit';

// Migrations need a session: on Neon that is the direct (unpooled) endpoint.
// `neon deploy` writes DATABASE_URL_UNPOOLED, so use it before the pooled URL.
const migrationUrl =
  process.env.DIRECT_URL?.trim() ||
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim();

if (!migrationUrl) {
  throw new Error('Set DATABASE_URL (or DATABASE_URL_UNPOOLED / DIRECT_URL) before running drizzle-kit.');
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

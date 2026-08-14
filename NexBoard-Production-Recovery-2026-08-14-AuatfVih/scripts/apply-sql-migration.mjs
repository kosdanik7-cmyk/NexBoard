import { readFile } from "node:fs/promises";
import { basename, resolve, sep } from "node:path";
import pg from "pg";

const requestedPath = process.argv[2];
if (!requestedPath) throw new Error("Usage: node scripts/apply-sql-migration.mjs <supabase migration file>");

const migrationsRoot = resolve("supabase", "migrations");
const migrationPath = resolve(requestedPath);
if (!migrationPath.startsWith(`${migrationsRoot}${sep}`)) throw new Error("Only checked-in Supabase migrations can be applied.");

const match = basename(migrationPath).match(/^(\d{14})_(.+)\.sql$/);
if (!match) throw new Error("Migration filenames must use the Supabase timestamp_name.sql format.");

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
if (!connectionString) throw new Error("No production Postgres connection is configured.");

const [, version, name] = match;
const sql = await readFile(migrationPath, "utf8");
const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
  application_name: "nexboard-release-migration",
});

await client.connect();
try {
  const existing = await client.query("select 1 from supabase_migrations.schema_migrations where version=$1", [version]);
  if (existing.rowCount) {
    process.stdout.write(`${JSON.stringify({ version, applied: false, reason: "already_applied" })}\n`);
  } else {
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query(
        "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
        [version, name, [sql]],
      );
      await client.query("commit");
      process.stdout.write(`${JSON.stringify({ version, applied: true })}\n`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}

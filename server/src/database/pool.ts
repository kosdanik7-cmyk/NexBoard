import pg, { type PoolClient, type QueryResultRow } from "pg";
import { env } from "../config.js";
import { postgresConnectionString } from "./connection.js";

const { Pool } = pg;
const recentDatabaseFailures: number[] = [];

function recordDatabaseFailure() {
  const now = Date.now();
  recentDatabaseFailures.push(now);
  while (recentDatabaseFailures[0] && recentDatabaseFailures[0] < now - 60 * 60 * 1000) recentDatabaseFailures.shift();
}

export const pool = new Pool({
  connectionString: postgresConnectionString(env.DATABASE_URL, env.isProduction),
  max: env.NODE_ENV === "test" ? 4 : process.env.VERCEL ? 4 : 20,
  idleTimeoutMillis: process.env.VERCEL ? 5_000 : 30_000,
  connectionTimeoutMillis: 8_000,
  query_timeout: 15_000,
  statement_timeout: 15_000,
  keepAlive: true,
  ssl: env.isProduction ? { rejectUnauthorized: false } : undefined,
  application_name: "nexboard-api",
});

pool.on("error", (error) => { recordDatabaseFailure(); console.error(JSON.stringify({ level: "error", event: "database_pool_error", message: error.message })); });

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []) {
  try { return await pool.query<T>(text, values); }
  catch (error) { recordDatabaseFailure(); throw error; }
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  let client: PoolClient;
  try { client = await pool.connect(); }
  catch (error) { recordDatabaseFailure(); throw error; }
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    recordDatabaseFailure();
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export function databaseFailureSummary() {
  const now = Date.now();
  return {
    last5Minutes: recentDatabaseFailures.filter((at) => at >= now - 5 * 60 * 1000).length,
    lastHour: recentDatabaseFailures.length,
    lastFailureAt: recentDatabaseFailures.length ? new Date(recentDatabaseFailures[recentDatabaseFailures.length - 1]!).toISOString() : null,
  };
}

export async function closeDatabase() {
  await pool.end();
}

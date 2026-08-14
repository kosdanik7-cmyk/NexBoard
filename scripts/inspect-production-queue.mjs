import pg from "pg";

const connectionString = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("A production database URL is required.");
  process.exit(1);
}

const normalizedConnectionString = new URL(connectionString);
normalizedConnectionString.searchParams.delete("sslmode");
normalizedConnectionString.searchParams.delete("sslrootcert");

const client = new pg.Client({
  connectionString: normalizedConnectionString.toString(),
  ssl: connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
    ? undefined
    : { rejectUnauthorized: false },
});

try {
  await client.connect();
  const result = await client.query(`
    select
      type,
      coalesce(error_code, 'UNSPECIFIED') as error_code,
      count(*)::int as count,
      min(dead_lettered_at) as first_dead_letter,
      max(dead_lettered_at) as last_dead_letter
    from jobs
    where status = 'dead_letter'
    group by type, error_code
    order by count desc, type
  `);
  const storageErrors = await client.query(`
    select id, error_code, left(last_error, 500) as last_error, attempts, max_attempts
    from jobs
    where status = 'dead_letter' and type = 'storage.reconcile'
    order by dead_lettered_at desc
  `);
  const queued = await client.query(`
    select type, status, count(*)::int as count, min(run_after) as next_run
    from jobs
    where status in ('queued', 'retry')
    group by type, status
    order by next_run, type
  `);
  if (process.argv.includes("--retry-storage")) {
    const purposeColumn = await client.query(`
      select exists(
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'upload_sessions' and column_name = 'purpose'
      ) as available
    `);
    if (!purposeColumn.rows[0]?.available) throw new Error("The upload_sessions.purpose migration is not present; refusing to retry.");
    const retried = await client.query(`
      update jobs
      set status = 'queued', attempts = 0, run_after = now(), last_error = null,
          error_code = null, failure_reason = null, dead_lettered_at = null,
          locked_at = null, locked_by = null, lock_expires_at = null, updated_at = now()
      where status = 'dead_letter' and type = 'storage.reconcile' and error_code = '42703'
      returning id
    `);
    console.log(JSON.stringify({ retriedStorageJobs: retried.rowCount }));
  }
  console.log(JSON.stringify({ aggregates: result.rows, queued: queued.rows, storageErrors: storageErrors.rows }, null, 2));
} finally {
  await client.end();
}

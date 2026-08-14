# NexBoard analytics export

This optional `uv` project moves content-free aggregate reporting from Supabase Postgres into Parquet and, when enabled in the Supabase project, an Analytics Bucket backed by Apache Iceberg. It is not required for login, saving, uploads, or the live application.

## Run locally

1. Create a read-only database role that can select from `analytics_private` and set its connection string as `DATABASE_URL`.
2. Run `uv sync --locked`.
3. Run `uv run nexboard-analytics-export --view daily_product_usage --output exports/daily.parquet`.

## Optional Supabase Analytics Bucket

Analytics Buckets are an alpha Supabase feature. Create the bucket and target table in Supabase Studio first, then set `SUPABASE_ICEBERG_CATALOG_URI`, `SUPABASE_ICEBERG_TOKEN`, and `SUPABASE_ICEBERG_WAREHOUSE` from that bucket's connection panel. Append to an existing table with:

`uv run nexboard-analytics-export --view daily_product_usage --output exports/daily.parquet --iceberg-table nexboard.daily_product_usage`

Never commit any of those values. The export allowlist contains aggregates only; it cannot select canvas contents, filenames, email addresses, OAuth tokens, share codes, or AI conversations.

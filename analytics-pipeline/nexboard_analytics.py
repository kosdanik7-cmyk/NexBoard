"""Export content-free NexBoard aggregate telemetry to Parquet or Iceberg."""

from __future__ import annotations

import argparse
import os
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import psycopg
from pyiceberg.catalog import load_catalog


ALLOWED_VIEWS = {
    "daily_product_usage",
    "save_reliability_30d",
    "upload_reliability_30d",
    "product_funnel_30d",
    "system_health_hourly",
}


def read_aggregate(view: str) -> pd.DataFrame:
    database_url = os.environ.get("DATABASE_URL", "").strip()
    if not database_url:
        raise RuntimeError("DATABASE_URL is required. Use a read-only analytics database role in production.")
    if view not in ALLOWED_VIEWS:
        raise ValueError(f"Unsupported analytics view: {view}")
    with psycopg.connect(database_url, autocommit=True) as connection:
        with connection.cursor() as cursor:
            cursor.execute(f"select * from analytics_private.{view}")
            rows = cursor.fetchall()
            columns = [description.name for description in cursor.description or []]
    return pd.DataFrame(rows, columns=columns)


def write_parquet(frame: pd.DataFrame, output: Path) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(frame, preserve_index=False), output, compression="zstd")


def append_iceberg(frame: pd.DataFrame, identifier: str) -> None:
    uri = os.environ.get("SUPABASE_ICEBERG_CATALOG_URI", "").strip()
    token = os.environ.get("SUPABASE_ICEBERG_TOKEN", "").strip()
    warehouse = os.environ.get("SUPABASE_ICEBERG_WAREHOUSE", "").strip()
    if not uri or not token or not warehouse:
        raise RuntimeError("SUPABASE_ICEBERG_CATALOG_URI, SUPABASE_ICEBERG_TOKEN and SUPABASE_ICEBERG_WAREHOUSE are required.")
    catalog = load_catalog("supabase", type="rest", uri=uri, token=token, warehouse=warehouse)
    table = catalog.load_table(identifier)
    table.append(pa.Table.from_pandas(frame, preserve_index=False))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--view", choices=sorted(ALLOWED_VIEWS), default="daily_product_usage")
    parser.add_argument("--output", type=Path, default=Path("exports/daily_product_usage.parquet"))
    parser.add_argument("--iceberg-table", help="Optional existing Iceberg identifier, for example nexboard.daily_product_usage")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    frame = read_aggregate(args.view)
    write_parquet(frame, args.output)
    if args.iceberg_table:
        append_iceberg(frame, args.iceberg_table)
    print(f"Exported {len(frame)} aggregate rows from {args.view} to {args.output}")


if __name__ == "__main__":
    main()

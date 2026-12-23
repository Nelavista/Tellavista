"""Seed the reviewed Discover listings (verified student opportunities).

    $env:APP_ENV = "prod"
    $env:DATABASE_URL = "<PROD external Postgres URL>"
    $env:PRODGUARD_ALLOW = "1"
    apps\\api\\.venv\\Scripts\\python.exe -m tools.seed_discover [--new-only | --overwrite]

Reads `apps/api/app/seed/student_opportunities.json`. Idempotent: upserts by slug,
and leaves alone any row ops has since edited in the console unless `--overwrite`
is passed; `--new-only` adds missing listings and leaves every existing row as it
is. A new entry that looks like an existing listing (same application link, or same
title apart from the year) is skipped. Only entries with `verified_on`, a source URL and an application URL are
verified, and only those that pass every publish check are published.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / "apps" / "api"))

from tools.prodguard import guard  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Seed the reviewed Discover listings.")
    parser.add_argument(
        "--overwrite", action="store_true", help="Also update rows ops edited since."
    )
    parser.add_argument(
        "--new-only", action="store_true", help="Only add listings that are missing."
    )
    parser.add_argument(
        "--i-know-this-is-production",
        action="store_true",
        help=argparse.SUPPRESS,
    )
    args = parser.parse_args(argv)
    if args.new_only and args.overwrite:
        parser.error("--new-only and --overwrite contradict each other")

    guard("seed_discover")

    from app.db.session import SessionLocal
    from app.seed import student_opportunities

    with SessionLocal() as db:
        counts = student_opportunities.run(
            db, overwrite=args.overwrite, new_only=args.new_only
        )
        db.commit()

    print("seed_discover complete:")
    for key, value in counts.items():
        print(f"  {key}={value}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""M8: the V1 exporter carries the data V1 gained after the first export.

Discover listings with saves and applications, gig providers and gigs with theirs,
talent requests and campus maps. SQLite stands in for V1 Postgres, with the V1
column names, so the test proves the mapping without a V1 server.
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT))

from tools.export_v1 import export_database  # noqa: E402

T0 = datetime(2026, 12, 1, 9, 30)


def _schema() -> MetaData:
    m = MetaData()
    Table(
        "user", m,
        Column("id", Integer, primary_key=True),
        Column("username", String(150)),
        Column("email", String(150)),
        Column("password_hash", String(200)),
        Column("is_deleted", Boolean, default=False),
    )
    Table(
        "universities", m,
        Column("id", Integer, primary_key=True),
        Column("name", String(150)),
        Column("slug", String(160)),
    )
    Table(
        "student_opportunities", m,
        Column("id", Integer, primary_key=True),
        Column("slug", String(160)),
        Column("title", String(200)),
        Column("organization", String(150)),
        Column("summary", String(300)),
        Column("category", String(40)),
        Column("categories_json", Text),
        Column("disciplines_json", Text),
        Column("levels_json", Text),
        Column("tags_json", Text),
        Column("location_scope", String(20)),
        Column("deadline", Date),
        Column("deadline_time", String(5)),
        Column("is_rolling", Boolean),
        Column("manually_closed", Boolean),
        Column("keep_when_closed", Boolean),
        Column("funding_type", String(30)),
        Column("funding_amount_max", BigInteger),
        Column("funding_currency", String(3)),
        Column("application_url", String(500)),
        Column("verification_status", String(20)),
        Column("verified_by_id", Integer),
        Column("is_published", Boolean),
        Column("featured", Boolean),
        Column("is_archived", Boolean),
        Column("created_by_id", Integer),
        Column("created_at", DateTime),
        Column("updated_at", DateTime),
    )
    Table(
        "student_opportunity_saves", m,
        Column("id", Integer, primary_key=True),
        Column("user_id", Integer),
        Column("opportunity_id", Integer),
        Column("created_at", DateTime),
    )
    Table(
        "student_opportunity_applications", m,
        Column("id", Integer, primary_key=True),
        Column("user_id", Integer),
        Column("opportunity_id", Integer),
        Column("source", String(20)),
        Column("status", String(20)),
        Column("applied_at", DateTime),
    )
    Table(
        "gig_providers", m,
        Column("id", Integer, primary_key=True),
        Column("slug", String(60)),
        Column("name", String(120)),
        Column("kind", String(20)),
        Column("adapter", String(40)),
        Column("credentials_env", String(80)),
        Column("config_json", Text),
        Column("enabled", Boolean),
    )
    Table(
        "gigs", m,
        Column("id", Integer, primary_key=True),
        Column("slug", String(180)),
        Column("provider_id", Integer),
        Column("source_gig_id", String(120)),
        Column("origin", String(20)),
        Column("title", String(200)),
        Column("organization", String(150)),
        Column("skills_json", Text),
        Column("locked_fields_json", Text),
        Column("raw_json", Text),
        Column("duplicate_of_id", Integer),
        Column("is_published", Boolean),
        Column("created_at", DateTime),
        Column("updated_at", DateTime),
    )
    Table(
        "gig_saves", m,
        Column("id", Integer, primary_key=True),
        Column("user_id", Integer),
        Column("gig_id", Integer),
        Column("created_at", DateTime),
    )
    Table(
        "gig_applications", m,
        Column("id", Integer, primary_key=True),
        Column("user_id", Integer),
        Column("gig_id", Integer),
        Column("source", String(20)),
        Column("applied_at", DateTime),
    )
    Table(
        "talent_requests", m,
        Column("id", Integer, primary_key=True),
        Column("contact_name", String(120)),
        Column("company_name", String(150)),
        Column("work_email", String(200)),
        Column("job_title", String(120)),
        Column("country", String(80)),
        Column("need_summary", String(500)),
        Column("headcount", String(20)),
        Column("engagement_type", String(30)),
        Column("start_window", String(30)),
        Column("budget_range", String(30)),
        Column("details", Text),
        Column("status", String(30)),
        Column("admin_notes", Text),
        Column("created_at", DateTime),
        Column("updated_at", DateTime),
    )
    Table(
        "campuses", m,
        Column("id", Integer, primary_key=True),
        Column("university_id", Integer),
        Column("name", String(100)),
        Column("latitude", Float),
        Column("longitude", Float),
    )
    Table(
        "campus_locations", m,
        Column("id", Integer, primary_key=True),
        Column("campus_id", Integer),
        Column("name", String(200)),
        Column("category", String(40)),
        Column("description", Text),
        Column("latitude", Float),
        Column("longitude", Float),
        Column("image_path", String(200)),
        Column("is_active", Boolean),
    )
    return m


def _insert(conn, table: Table, rows: list[dict]) -> None:
    # One statement per row: the rows leave out different columns.
    for row in rows:
        conn.execute(table.insert(), row)


def _seed(engine) -> None:
    m = _schema()
    m.create_all(engine)
    t = m.tables
    with engine.begin() as conn:
        _insert(conn, t["user"], [
            {"id": 1, "username": "ada", "email": "Ada@Example.test", "password_hash": "pbkdf2:x"},
            {"id": 2, "username": "gone", "email": "gone@example.test", "is_deleted": True},
        ])
        _insert(conn, t["universities"], [
            {"id": 1, "name": "Lagos State University", "slug": "lagos-state-university"},
        ])
        _insert(conn, t["student_opportunities"], [{
            "id": 7, "slug": "tef-2026", "title": "TEF Entrepreneurship", "organization": "TEF",
            "category": "funding", "categories_json": '["funding", "business"]',
            "disciplines_json": '["all"]', "levels_json": "not json", "tags_json": None,
            "location_scope": "africa", "deadline": date(2027, 1, 31), "deadline_time": "23:59",
            "is_rolling": False, "manually_closed": False, "keep_when_closed": True,
            "funding_type": "grant", "funding_amount_max": 5000, "funding_currency": "USD",
            "application_url": "https://tef.test/apply", "verification_status": "verified",
            "verified_by_id": 1, "is_published": True, "featured": False, "is_archived": False,
            "created_by_id": 1, "created_at": T0, "updated_at": T0,
        }])
        _insert(conn, t["student_opportunity_saves"], [
            {"id": 1, "user_id": 1, "opportunity_id": 7, "created_at": T0},
            {"id": 2, "user_id": 2, "opportunity_id": 7, "created_at": T0},  # deleted student
        ])
        _insert(conn, t["student_opportunity_applications"], [
            {"id": 1, "user_id": 1, "opportunity_id": 7, "source": "self_reported",
             "status": "applied", "applied_at": T0},
        ])
        _insert(conn, t["gig_providers"], [
            {"id": 3, "slug": "manual", "name": "Nelavista", "kind": "manual", "adapter": "manual",
             "config_json": "{}", "enabled": True},
            {"id": 4, "slug": "remotive", "name": "Remotive", "kind": "api", "adapter": "remotive",
             "credentials_env": "REMOTIVE_KEY", "config_json": '{"limit": 50}', "enabled": False},
        ])
        _insert(conn, t["gigs"], [
            {"id": 10, "slug": "logo-design", "provider_id": 3, "origin": "manual",
             "title": "Logo design", "organization": "Acme", "skills_json": '["design"]',
             "locked_fields_json": '["title"]', "raw_json": '{"big": "payload"}',
             "is_published": True, "created_at": T0, "updated_at": T0},
            {"id": 11, "slug": "logo-design-2", "provider_id": 4, "source_gig_id": "r-9",
             "origin": "external", "title": "Logo design", "organization": "Acme",
             "duplicate_of_id": 10, "is_published": False, "created_at": T0, "updated_at": T0},
        ])
        _insert(conn, t["gig_saves"], [{"id": 1, "user_id": 1, "gig_id": 10, "created_at": T0}])
        _insert(conn, t["gig_applications"], [
            {"id": 1, "user_id": 1, "gig_id": 10, "source": "self_reported", "applied_at": T0},
        ])
        _insert(conn, t["talent_requests"], [{
            "id": 5, "contact_name": "Bola", "company_name": "Paystack-ish", "work_email": "Bola@Co.test",
            "job_title": "CTO", "country": "Nigeria", "need_summary": "Two data annotators",
            "headcount": "2-5", "engagement_type": "contract", "start_window": "asap",
            "budget_range": "300_600", "details": "Yoruba speakers.", "status": "shortlist_sent",
            "admin_notes": "Called on Monday", "created_at": T0, "updated_at": T0,
        }])
        _insert(conn, t["campuses"], [
            {"id": 1, "university_id": 1, "name": "Main Campus", "latitude": 6.47, "longitude": 3.2},
        ])
        _insert(conn, t["campus_locations"], [
            {"id": 1, "campus_id": 1, "name": "Senate Building", "category": "admin",
             "latitude": 6.4712, "longitude": 3.1999, "image_path": "senate.jpg", "is_active": True},
            {"id": 2, "campus_id": 1, "name": "No position", "latitude": None, "longitude": None},
        ])


def test_export_carries_the_newer_v1_sections(tmp_path) -> None:
    path = tmp_path / "v1.db"
    engine = create_engine(f"sqlite:///{path}")
    _seed(engine)
    engine.dispose()

    data = export_database(f"sqlite:///{path}")
    counts = data["meta"]["counts"]
    warnings = data["meta"]["warnings"]

    assert {k: counts[k] for k in (
        "discover", "discover_saves", "discover_applications", "gig_providers", "gigs",
        "gig_saves", "gig_applications", "talent_requests", "campus_maps",
    )} == {
        "discover": 1, "discover_saves": 1, "discover_applications": 1, "gig_providers": 2,
        "gigs": 2, "gig_saves": 1, "gig_applications": 1, "talent_requests": 1, "campus_maps": 1,
    }

    listing = data["discover"][0]
    assert listing["extra_categories"] == ["business"]  # the primary is not repeated
    assert listing["levels"] == []  # bad JSON is an empty list, not a crash
    assert listing["deadline"] == "2027-01-31"
    assert listing["verified_by_email"] == "ada@example.test"
    assert listing["funding_type"] == "grant" and listing["keep_when_closed"] is True

    # Students are carried by email; the deleted student's save is dropped, loudly.
    assert data["discover_saves"] == [
        {"user_email": "ada@example.test", "opportunity_slug": "tef-2026",
         "created_at": "2026-12-01T09:30:00"}
    ]
    assert any("Discover saves belong to a student" in w for w in warnings)

    providers = {p["slug"]: p for p in data["gig_providers"]}
    assert providers["remotive"]["credentials_env"] == "REMOTIVE_KEY"
    assert providers["remotive"]["config"] == {"limit": 50}

    gigs = {g["slug"]: g for g in data["gigs"]}
    assert gigs["logo-design"]["skills"] == ["design"]
    assert gigs["logo-design"]["locked_fields"] == ["title"]
    assert "raw" not in gigs["logo-design"] and "raw_json" not in gigs["logo-design"]
    assert gigs["logo-design-2"]["duplicate_of_slug"] == "logo-design"
    assert data["gig_applications"][0]["gig_slug"] == "logo-design"

    request = data["talent_requests"][0]
    assert request["email"] == "bola@co.test"
    assert request["status"] == "qualified"  # V1 shortlist_sent has no V2 twin
    assert request["timeline"] == "asap" and request["budget"] == "300_600"
    assert request["role"] == "Two data annotators"
    assert request["details"].startswith("Yoruba speakers.")
    assert "Contact's job title: CTO" in request["details"]
    assert "Engagement: contract" in request["details"]
    assert any("'shortlist_sent' imported as 'qualified'" in w for w in warnings)

    campus = data["campus_maps"][0]
    assert campus["university_slug"] == "lagos-state-university"
    assert [p["name"] for p in campus["locations"]] == ["Senate Building"]
    assert any("campus location 2 has no name or position" in w for w in warnings)
    assert any("have a photo on V1" in w for w in warnings)

    # The file the CLI writes must be plain JSON.
    json.dumps(data)


def test_the_export_round_trips_through_the_v2_importer(tmp_path, db) -> None:
    from sqlalchemy import func, select

    from app.models.discover import StudentOpportunityApplication, StudentOpportunitySave
    from app.models.gigs import Gig, GigApplication, GigSave
    from app.models.ops import CampusInfo
    from app.models.talent_requests import TalentRequest
    from app.services.imports import v1 as importer

    path = tmp_path / "v1.db"
    engine = create_engine(f"sqlite:///{path}")
    _seed(engine)
    engine.dispose()
    data = json.loads(json.dumps(export_database(f"sqlite:///{path}"), default=str))

    run = importer.run_import(db, data=data, mode="apply")

    def count(model) -> int:
        return db.scalar(select(func.count()).select_from(model))

    assert count(StudentOpportunitySave) == 1
    assert count(StudentOpportunityApplication) == 1
    assert count(Gig) == 2 and count(GigSave) == 1 and count(GigApplication) == 1
    assert count(TalentRequest) == 1
    assert count(CampusInfo) == 1
    newer = [s for s in run.counts if s not in importer.BASE_SECTIONS]
    assert all(run.counts[s]["errors"] == [] for s in newer), {s: run.counts[s]["errors"] for s in newer}

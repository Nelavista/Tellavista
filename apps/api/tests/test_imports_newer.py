"""M8: V1's newer data reaches V2 once, follows V1 edits, and never duplicates.

Discover listings with saves and applications, gigs with theirs, talent requests
and campus maps, through the same `run_import` as students and content.
"""
from __future__ import annotations

import copy
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.discover import (
    StudentOpportunity,
    StudentOpportunityApplication,
    StudentOpportunitySave,
)
from app.models.gigs import Gig, GigApplication, GigProvider, GigSave
from app.models.ops import CampusInfo, CampusMap
from app.models.talent_requests import TalentRequest
from app.services.imports import v1 as importer

EXPORT = {
    "users": [
        {"id": 1, "email": "ada@example.test", "username": "ada", "password_hash": "pbkdf2:x"},
    ],
    "taxonomy": [
        {"name": "Lagos State University", "slug": "lagos-state-university", "faculties": []},
    ],
    "materials": [],
    "questions": [],
    "skills": [],
    "discover": [
        {
            "slug": "tef-2026",
            "title": "TEF Entrepreneurship",
            "organization": "TEF",
            "category": "funding",
            "extra_categories": ["business"],
            "disciplines": ["all"],
            "deadline": "2027-01-31",
            "application_url": "https://tef.test/apply",
            "source_url": "javascript:alert(1)",
            "verification_status": "verified",
            "verified_by_email": "ada@example.test",
            "is_published": True,
            "created_at": "2026-12-01T09:30:00",
            "updated_at": "2026-12-01T09:30:00",
            "funding_type": "grant",
        },
        {
            "slug": "unverified-but-published",
            "title": "Not checked yet",
            "organization": "Somebody",
            "verification_status": "unverified",
            "is_published": True,
            "updated_at": "2026-12-01T09:30:00",
        },
    ],
    "discover_saves": [
        {"user_email": "ada@example.test", "opportunity_slug": "tef-2026",
         "created_at": "2026-12-02T10:00:00"},
        {"user_email": "nobody@example.test", "opportunity_slug": "tef-2026"},
    ],
    "discover_applications": [
        {"user_email": "ada@example.test", "opportunity_slug": "tef-2026",
         "applied_at": "2026-12-03T10:00:00", "source": "partner"},
    ],
    "gig_providers": [
        {"slug": "manual", "name": "Nelavista", "kind": "manual", "adapter": "manual",
         "enabled": True, "config": {}},
    ],
    "gigs": [
        {"slug": "logo-design-2", "provider_slug": "manual", "title": "Logo design",
         "organization": "Acme", "duplicate_of_slug": "logo-design",
         "updated_at": "2026-12-01T09:30:00"},
        {"slug": "logo-design", "provider_slug": "manual", "origin": "manual",
         "title": "Logo design", "organization": "Acme", "skills": ["design"],
         "is_published": True, "updated_at": "2026-12-01T09:30:00"},
        {"slug": "orphan", "provider_slug": "missing", "title": "Orphan", "organization": "X"},
    ],
    "gig_saves": [{"user_email": "ada@example.test", "gig_slug": "logo-design"}],
    "gig_applications": [{"user_email": "ada@example.test", "gig_slug": "logo-design"}],
    "talent_requests": [
        {
            "v1_id": 5,
            "company": "Acme",
            "contact_name": "Bola",
            "email": "bola@co.test",
            "role": "Two data annotators",
            "headcount": "2-5",
            "timeline": "asap",
            "budget": "300_600",
            "details": "Yoruba speakers.",
            "status": "contacted",
            "notes": "Called on Monday",
            "created_at": "2026-12-01T09:30:00",
            "updated_at": "2026-12-01T09:30:00",
        }
    ],
    "campus_maps": [
        {
            "university": "Lagos State University",
            "university_slug": "lagos-state-university",
            "latitude": 6.47,
            "longitude": 3.2,
            "locations": [
                {"name": "Senate Building", "category": "admin", "latitude": 6.4712,
                 "longitude": 3.1999, "is_active": True},
                {"name": "Main Library", "category": None, "latitude": 6.4648,
                 "longitude": 3.2007, "is_active": False},
            ],
        },
        {"university": "Nowhere University", "university_slug": "nowhere", "locations": []},
    ],
}


def _apply(db: Session, data: dict | None = None):
    return importer.run_import(db, data=data or EXPORT, mode="apply")


def test_newer_sections_are_imported(db: Session) -> None:
    run = _apply(db)

    tef = db.scalar(select(StudentOpportunity).where(StudentOpportunity.slug == "tef-2026"))
    assert tef is not None and tef.is_published and tef.verified_by is not None
    assert tef.extra_categories == ["business"]
    assert tef.application_url == "https://tef.test/apply"
    assert tef.source_url is None  # an unsafe link is refused, as in the admin form
    assert tef.funding_type == "grant"  # V1 PR #44 fields come across (M7)
    unverified = db.scalar(
        select(StudentOpportunity).where(StudentOpportunity.slug == "unverified-but-published")
    )
    assert unverified.is_published is False
    assert any("published on V1 but not verified" in e for e in run.counts["discover"]["errors"])

    assert len(db.scalars(select(StudentOpportunitySave)).all()) == 1
    assert run.counts["discover_saves"]["errors"] == [
        "Discover save for 'tef-2026': student not found"
    ]
    application = db.scalars(select(StudentOpportunityApplication)).one()
    assert application.source == "self_reported"  # never shown as confirmed

    provider = db.scalar(select(GigProvider).where(GigProvider.slug == "manual"))
    assert provider is not None and provider.enabled
    duplicate = db.scalar(select(Gig).where(Gig.slug == "logo-design-2"))
    original = db.scalar(select(Gig).where(Gig.slug == "logo-design"))
    assert duplicate.duplicate_of_id == original.id  # resolved even though it came later
    assert original.skills == ["design"]
    assert any("provider 'missing' not found" in e for e in run.counts["gigs"]["errors"])
    assert len(db.scalars(select(GigSave)).all()) == 1
    assert len(db.scalars(select(GigApplication)).all()) == 1

    request = db.scalars(select(TalentRequest)).one()
    assert request.company == "Acme" and request.email == "bola@co.test"
    assert request.status == "contacted"
    assert request.notes.startswith("[V1 request 5]")
    assert "Called on Monday" in request.notes

    points = {p.title: p for p in db.scalars(select(CampusInfo)).all()}
    assert set(points) == {"Senate Building", "Main Library"}
    assert points["Senate Building"].category == "admin"
    assert points["Main Library"].category == "library"  # filled from the name
    assert points["Main Library"].is_published is False
    assert db.scalars(select(CampusMap)).one().center_lat_micro == 6_470_000
    assert any("university not found" in e for e in run.counts["campus_maps"]["errors"])


def test_a_dry_run_writes_none_of_the_newer_data(db: Session) -> None:
    importer.run_import(db, data=EXPORT, mode="dry_run")

    assert db.scalars(select(StudentOpportunity)).all() == []
    assert db.scalars(select(Gig)).all() == []
    assert db.scalars(select(TalentRequest)).all() == []
    assert db.scalars(select(CampusInfo)).all() == []


def test_running_the_import_again_does_not_duplicate(db: Session) -> None:
    _apply(db)
    second = _apply(db)

    assert len(db.scalars(select(StudentOpportunity)).all()) == 2
    assert len(db.scalars(select(StudentOpportunitySave)).all()) == 1
    assert len(db.scalars(select(Gig)).all()) == 2
    assert len(db.scalars(select(GigProvider)).all()) == 1
    assert len(db.scalars(select(TalentRequest)).all()) == 1
    assert len(db.scalars(select(CampusInfo)).all()) == 2
    for section in ("discover", "gigs", "talent_requests", "discover_saves", "campus_maps"):
        assert second.counts[section]["created"] == 0, section
        assert second.counts[section]["updated"] == 0, section


def test_a_listing_edited_on_v1_later_replaces_v2s_copy(db: Session) -> None:
    _apply(db)
    later = copy.deepcopy(EXPORT)
    later["discover"][0]["title"] = "TEF Entrepreneurship 2026, extended"
    later["discover"][0]["updated_at"] = datetime.now(UTC).replace(year=2099).isoformat()
    later["talent_requests"][0]["status"] = "closed"
    later["talent_requests"][0]["updated_at"] = "2099-01-01T00:00:00"

    run = _apply(db, later)

    tef = db.scalar(select(StudentOpportunity).where(StudentOpportunity.slug == "tef-2026"))
    assert tef.title == "TEF Entrepreneurship 2026, extended"
    assert run.counts["discover"]["updated"] == 1
    assert db.scalars(select(TalentRequest)).one().status == "closed"


def test_a_v2_edit_newer_than_v1_is_kept(db: Session) -> None:
    _apply(db)
    tef = db.scalar(select(StudentOpportunity).where(StudentOpportunity.slug == "tef-2026"))
    tef.title = "Edited in V2"
    db.flush()
    stale = copy.deepcopy(EXPORT)
    stale["discover"][0]["title"] = "Older V1 title"

    _apply(db, stale)

    assert db.get(StudentOpportunity, tef.id).title == "Edited in V2"


def test_an_old_export_without_the_newer_sections_still_imports(db: Session) -> None:
    old = {key: EXPORT[key] for key in ("users", "taxonomy", "materials", "questions", "skills")}

    run = _apply(db, old)

    assert set(run.counts) == {"users", "taxonomy", "materials", "questions", "skills"}
    report = importer.reconciliation(run)
    assert set(report["sections"]) == {"users", "taxonomy", "materials", "questions", "skills"}


def test_a_talent_request_is_still_recognised_after_ops_edit_its_notes(db: Session) -> None:
    _apply(db)
    request = db.scalars(select(TalentRequest)).one()
    request.notes = f"Shortlist sent 20 Dec.\n{request.notes}"
    db.flush()

    _apply(db)

    assert len(db.scalars(select(TalentRequest)).all()) == 1

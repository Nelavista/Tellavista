"""V1 bridge, part two: the data V1 gained after the first export (M8).

Discover listings with students' saves and "I applied" records, gig providers and
gigs with their saves and applications, employer talent requests, and campus maps.
Same rules as ``v1.py``: one-way, idempotent, dry-run safe, counts per section.

How a second run treats a row that already exists in V2:

* **Listings and gigs** (Discover, gigs): newest wins. V1 stays the live site until
  the switch, so ops keep editing there; a V1 row changed since V2's copy was last
  written replaces V2's content. A V2 copy edited later than V1's is left alone.
* **Talent requests**: the same newest-wins rule, so a status moved on V1 after the
  first import follows. A request is recognised by the ``[V1 request N]`` marker the
  import writes into its internal notes, because V2 has no external-id column.
* **Gig providers and campus map points**: created when missing, never overwritten.
  Provider sync settings and map points are things ops tune in V2 itself.
* **Saves and applications**: created when missing; never removed.

Students are found by email (the users section runs first, in the same run), and
listings by slug. A row whose student or listing is missing is an error in the
report, never a silent drop.
"""
from __future__ import annotations

from collections.abc import Callable
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.time import as_utc
from app.models.academia import University
from app.models.discover import (
    VERIFICATION_STATUSES,
    VERIFICATION_VERIFIED,
    StudentOpportunity,
    StudentOpportunityApplication,
    StudentOpportunitySave,
)
from app.models.gigs import (
    ORIGINS,
    SOURCE_STATUSES,
    SOURCE_UNKNOWN,
    Gig,
    GigApplication,
    GigProvider,
    GigSave,
)
from app.models.identity import User
from app.models.ops import CampusInfo, CampusMap
from app.models.talent_requests import STATUSES as TALENT_STATUSES
from app.models.talent_requests import TalentRequest
from app.services.academia.campus_maps import (
    DEFAULT_CATEGORY,
    DEFAULT_ZOOM,
    category_from_name,
    to_micro,
)
from app.services.discover.catalog import (
    CLOSING_TIME_RE,
    CURRENCIES,
    FUNDING_TYPE_CLASS,
    MAX_FUNDING_AMOUNT,
    safe_external_url,
)

# Kept in step with app.seed.campus_map.SEED_KIND, so seeded and imported points
# dedupe against each other on (university, title).
CAMPUS_KIND = "map"


def _text(value: Any, limit: int | None = None) -> str | None:
    from app.services.imports.v1 import _clip

    if limit is None:
        text = str(value).strip() if value is not None else ""
        return text or None
    return _clip(value, limit)


def _dt(value: Any) -> datetime | None:
    if value in (None, ""):
        return None
    if isinstance(value, datetime):
        return as_utc(value)
    try:
        return as_utc(datetime.fromisoformat(str(value).replace("Z", "+00:00")))
    except ValueError:
        return None


def _date(value: Any) -> date | None:
    if value in (None, ""):
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item) for item in value if str(item).strip()]


def _int(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _amount(value: Any) -> int | None:
    amount = _int(value)
    return amount if amount and 0 < amount <= MAX_FUNDING_AMOUNT else None


class _Users:
    """Email -> V2 user id, cached for the run."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.cache: dict[str, int | None] = {}

    def id(self, email: Any) -> int | None:
        key = str(email or "").strip().lower()
        if not key:
            return None
        if key not in self.cache:
            self.cache[key] = self.db.scalar(select(User.id).where(User.email == key))
        return self.cache[key]


def _v1_is_newer(row: dict, current: Any) -> bool:
    """True when V1 changed the row after V2's copy was last written."""
    v1_time = _dt(row.get("updated_at")) or _dt(row.get("created_at"))
    v2_time = as_utc(getattr(current, "updated_at", None))
    if v1_time is None:
        return False
    return v2_time is None or v1_time > v2_time


def _stamps(row: dict) -> dict[str, datetime]:
    """V1's created/updated times, only when present: passing None would write NULL
    over the column's server default."""
    created = _dt(row.get("created_at"))
    updated = _dt(row.get("updated_at")) or created
    stamps: dict[str, datetime] = {}
    if created is not None:
        stamps["created_at"] = created
    if updated is not None:
        stamps["updated_at"] = updated
    return stamps


def _apply(target: Any, fields: dict[str, Any]) -> bool:
    changed = False
    for name, value in fields.items():
        if getattr(target, name) != value:
            setattr(target, name, value)
            changed = True
    return changed


# --- Discover ----------------------------------------------------------------


def _discover_fields(row: dict, users: _Users) -> dict[str, Any]:
    verification = str(row.get("verification_status") or "unverified")
    if verification not in VERIFICATION_STATUSES:
        verification = "unverified"
    published = bool(row.get("is_published")) and verification == VERIFICATION_VERIFIED
    closing_time = _text(row.get("deadline_time"))
    funding_type = _text(row.get("funding_type"))
    currency = (_text(row.get("funding_currency")) or "").upper()
    return {
        "title": _text(row.get("title"), 200) or "",
        "organization": _text(row.get("organization"), 150) or "",
        "summary": _text(row.get("summary"), 300),
        "description": _text(row.get("description")),
        "eligibility": _text(row.get("eligibility")),
        "benefits": _text(row.get("benefits")),
        "requirements": _text(row.get("requirements")),
        "application_steps": _text(row.get("application_steps")),
        "eligible_summary": _text(row.get("eligible_summary"), 150),
        "category": (_text(row.get("category")) or "other")[:40],
        "extra_categories": _list(row.get("extra_categories")) or None,
        "disciplines": _list(row.get("disciplines")) or None,
        "levels": _list(row.get("levels")) or None,
        "tags": _list(row.get("tags")) or None,
        "location_scope": (_text(row.get("location_scope")) or "nigeria")[:20],
        "location": _text(row.get("location"), 150),
        "delivery_format": (_text(row.get("delivery_format")) or "")[:20] or None,
        "opens_at": _date(row.get("opens_at")),
        "deadline": _date(row.get("deadline")),
        "is_rolling": bool(row.get("is_rolling")),
        "deadline_note": _text(row.get("deadline_note"), 200),
        "manually_closed": bool(row.get("manually_closed")),
        "deadline_time": closing_time if closing_time and CLOSING_TIME_RE.fullmatch(closing_time) else None,
        "keep_when_closed": bool(row.get("keep_when_closed")),
        "funding_type": funding_type if funding_type in FUNDING_TYPE_CLASS else None,
        "funding_amount_min": _amount(row.get("funding_amount_min")),
        "funding_amount_max": _amount(row.get("funding_amount_max")),
        "funding_currency": currency if currency in CURRENCIES else None,
        "funding_note": _text(row.get("funding_note"), 200),
        "application_url": safe_external_url(row.get("application_url")),
        "official_website": safe_external_url(row.get("official_website")),
        "source_url": safe_external_url(row.get("source_url")),
        "is_partner": bool(row.get("is_partner")),
        "partner_note": _text(row.get("partner_note"), 300),
        "verification_status": verification,
        "verified_at": _dt(row.get("verified_at")),
        "verified_by": users.id(row.get("verified_by_email")),
        "last_checked_at": _dt(row.get("last_checked_at")),
        "verification_notes": _text(row.get("verification_notes")),
        # The V2 rule: only a verified listing reaches students.
        "is_published": published,
        "featured": bool(row.get("featured")),
        "is_archived": bool(row.get("is_archived")),
        "published_at": _dt(row.get("published_at")),
    }


def import_discover(db: Session, rows: list[dict], counts: Any) -> None:
    users = _Users(db)
    for row in rows:
        counts.read += 1
        slug = str(row.get("slug") or "").strip()[:160]
        if not slug or not str(row.get("title") or "").strip():
            counts.errors.append(f"listing {slug!r}: missing slug or title")
            continue
        fields = _discover_fields(row, users)
        if row.get("is_published") and not fields["is_published"]:
            counts.errors.append(f"listing {slug!r}: published on V1 but not verified; imported unpublished")
        current = db.scalar(select(StudentOpportunity).where(StudentOpportunity.slug == slug))
        if current is None:
            db.add(
                StudentOpportunity(
                    slug=slug,
                    created_by=users.id(row.get("created_by_email")),
                    **_stamps(row),
                    **fields,
                )
            )
            db.flush()
            counts.created += 1
        elif _v1_is_newer(row, current) and _apply(current, fields):
            db.flush()
            counts.updated += 1
        else:
            counts.skipped += 1


def _import_links(
    db: Session,
    rows: list[dict],
    counts: Any,
    *,
    parent: Callable[[str], int | None],
    parent_key: str,
    model: type,
    fk: str,
    time_key: str,
    label: str,
) -> None:
    users = _Users(db)
    for row in rows:
        counts.read += 1
        user_id = users.id(row.get("user_email"))
        slug = str(row.get(parent_key) or "")
        parent_id = parent(slug)
        if user_id is None or parent_id is None:
            missing = "student" if user_id is None else "listing"
            counts.errors.append(f"{label} for {slug!r}: {missing} not found")
            continue
        exists = db.scalar(
            select(model.id).where(model.user_id == user_id, getattr(model, fk) == parent_id)
        )
        if exists is not None:
            counts.skipped += 1
            continue
        values: dict[str, Any] = {"user_id": user_id, fk: parent_id}
        moment = _dt(row.get(time_key))
        if moment is not None:
            values[time_key] = moment
        if "source" in row and hasattr(model, "source"):
            values["source"] = "self_reported"
        db.add(model(**values))
        db.flush()
        counts.created += 1


def _opportunity_id(db: Session) -> Callable[[str], int | None]:
    cache: dict[str, int | None] = {}

    def find(slug: str) -> int | None:
        if slug not in cache:
            cache[slug] = db.scalar(
                select(StudentOpportunity.id).where(StudentOpportunity.slug == slug)
            )
        return cache[slug]

    return find


def import_discover_saves(db: Session, rows: list[dict], counts: Any) -> None:
    _import_links(
        db, rows, counts, parent=_opportunity_id(db), parent_key="opportunity_slug",
        model=StudentOpportunitySave, fk="opportunity_id", time_key="created_at",
        label="Discover save",
    )


def import_discover_applications(db: Session, rows: list[dict], counts: Any) -> None:
    # "I applied" is self-reported on V1 too; V2 never shows it as confirmed.
    _import_links(
        db, rows, counts, parent=_opportunity_id(db), parent_key="opportunity_slug",
        model=StudentOpportunityApplication, fk="opportunity_id", time_key="applied_at",
        label="Discover application",
    )


# --- Gigs --------------------------------------------------------------------


def import_gig_providers(db: Session, rows: list[dict], counts: Any) -> None:
    for row in rows:
        counts.read += 1
        slug = str(row.get("slug") or "").strip()[:60]
        if not slug:
            counts.errors.append("gig provider without a slug")
            continue
        if db.scalar(select(GigProvider.id).where(GigProvider.slug == slug)) is not None:
            counts.skipped += 1
            continue
        config = row.get("config")
        db.add(
            GigProvider(
                slug=slug,
                name=_text(row.get("name"), 120) or slug,
                kind=(_text(row.get("kind")) or "api")[:20],
                adapter=(_text(row.get("adapter")) or "manual")[:40],
                api_base_url=_text(row.get("api_base_url"), 500),
                auth_method=(_text(row.get("auth_method")) or "none")[:20],
                auth_param=_text(row.get("auth_param"), 60),
                credentials_env=_text(row.get("credentials_env"), 80),
                config=config if isinstance(config, dict) else None,
                website_url=_text(row.get("website_url"), 500),
                terms_url=_text(row.get("terms_url"), 500),
                redistribution_basis=_text(row.get("redistribution_basis")),
                redistribution_confirmed=bool(row.get("redistribution_confirmed")),
                attribution_text=_text(row.get("attribution_text"), 200),
                enabled=bool(row.get("enabled")),
                auto_publish=bool(row.get("auto_publish")),
                sync_frequency_minutes=_int(row.get("sync_frequency_minutes")) or 360,
                stale_after_hours=_int(row.get("stale_after_hours")) or 72,
            )
        )
        db.flush()
        counts.created += 1


def _gig_fields(row: dict, users: _Users) -> dict[str, Any]:
    origin = str(row.get("origin") or "external")
    source_status = str(row.get("source_status") or SOURCE_UNKNOWN).upper()
    override = str(row.get("status_override") or "").upper() or None
    return {
        "source_gig_id": _text(row.get("source_gig_id"), 120),
        "origin": origin if origin in ORIGINS else "external",
        "title": _text(row.get("title"), 200) or "",
        "organization": _text(row.get("organization"), 150) or "",
        "organization_logo_url": safe_external_url(row.get("organization_logo_url")),
        "summary": _text(row.get("summary"), 300),
        "description": _text(row.get("description")),
        "requirements": _text(row.get("requirements")),
        "eligibility": _text(row.get("eligibility")),
        "category": (_text(row.get("category")) or "other")[:40],
        "skills": _list(row.get("skills")) or None,
        "pay_min": _int(row.get("pay_min")),
        "pay_max": _int(row.get("pay_max")),
        "currency": _text(row.get("currency"), 10),
        "pay_type": (_text(row.get("pay_type")) or "not_stated")[:20],
        "pay_text": _text(row.get("pay_text"), 120),
        "work_type": (_text(row.get("work_type")) or "")[:20] or None,
        "location_type": (_text(row.get("location_type")) or "remote")[:20],
        "location": _text(row.get("location"), 200),
        "application_url": safe_external_url(row.get("application_url")),
        "source_url": safe_external_url(row.get("source_url")),
        "external_reference": _text(row.get("external_reference"), 200),
        "posted_at": _dt(row.get("posted_at")),
        "deadline": _date(row.get("deadline")),
        "source_status": source_status if source_status in SOURCE_STATUSES else SOURCE_UNKNOWN,
        "status_override": override if override in SOURCE_STATUSES else None,
        "last_verified_at": _dt(row.get("last_verified_at")),
        "last_synced_at": _dt(row.get("last_synced_at")),
        "last_seen_at": _dt(row.get("last_seen_at")),
        "closed_at": _dt(row.get("closed_at")),
        "dedupe_key": _text(row.get("dedupe_key"), 64),
        "locked_fields": _list(row.get("locked_fields")) or None,
        "is_published": bool(row.get("is_published")),
        "featured": bool(row.get("featured")),
        "is_archived": bool(row.get("is_archived")),
        "removed_reason": _text(row.get("removed_reason"), 200),
        "verified_by": users.id(row.get("verified_by_email")),
        "published_at": _dt(row.get("published_at")),
    }


def import_gigs(db: Session, rows: list[dict], counts: Any) -> None:
    users = _Users(db)
    providers: dict[str, int | None] = {}
    duplicates: list[tuple[str, str]] = []
    for row in rows:
        counts.read += 1
        slug = str(row.get("slug") or "").strip()[:180]
        provider_slug = str(row.get("provider_slug") or "")
        if provider_slug not in providers:
            providers[provider_slug] = db.scalar(
                select(GigProvider.id).where(GigProvider.slug == provider_slug)
            )
        provider_id = providers[provider_slug]
        if not slug or not str(row.get("title") or "").strip():
            counts.errors.append(f"gig {slug!r}: missing slug or title")
            continue
        if provider_id is None:
            counts.errors.append(f"gig {slug!r}: provider {provider_slug!r} not found")
            continue
        fields = _gig_fields(row, users)
        current = db.scalar(select(Gig).where(Gig.slug == slug))
        if current is None and fields["source_gig_id"]:
            # The same listing synced into V2 under another slug.
            current = db.scalar(
                select(Gig).where(
                    Gig.provider_id == provider_id, Gig.source_gig_id == fields["source_gig_id"]
                )
            )
        if current is None:
            db.add(
                Gig(
                    slug=slug,
                    provider_id=provider_id,
                    created_by=users.id(row.get("created_by_email")),
                    **_stamps(row),
                    **fields,
                )
            )
            db.flush()
            counts.created += 1
        elif _v1_is_newer(row, current) and _apply(current, fields):
            db.flush()
            counts.updated += 1
        else:
            counts.skipped += 1
        if row.get("duplicate_of_slug"):
            duplicates.append((slug, str(row["duplicate_of_slug"])))

    # Second pass: a duplicate can point at a gig later in the file.
    for slug, original_slug in duplicates:
        gig = db.scalar(select(Gig).where(Gig.slug == slug))
        original = db.scalar(select(Gig.id).where(Gig.slug == original_slug))
        if gig is not None and original is not None and gig.duplicate_of_id is None:
            gig.duplicate_of_id = original
    db.flush()


def _gig_id(db: Session) -> Callable[[str], int | None]:
    cache: dict[str, int | None] = {}

    def find(slug: str) -> int | None:
        if slug not in cache:
            cache[slug] = db.scalar(select(Gig.id).where(Gig.slug == slug))
        return cache[slug]

    return find


def import_gig_saves(db: Session, rows: list[dict], counts: Any) -> None:
    _import_links(
        db, rows, counts, parent=_gig_id(db), parent_key="gig_slug",
        model=GigSave, fk="gig_id", time_key="created_at", label="gig save",
    )


def import_gig_applications(db: Session, rows: list[dict], counts: Any) -> None:
    _import_links(
        db, rows, counts, parent=_gig_id(db), parent_key="gig_slug",
        model=GigApplication, fk="gig_id", time_key="applied_at", label="gig application",
    )


# --- Talent requests ---------------------------------------------------------


def _marker(v1_id: Any) -> str:
    return f"[V1 request {v1_id}]"


def _with_marker(notes: Any, v1_id: Any) -> str:
    body = str(notes or "").strip()
    marker = _marker(v1_id)
    return f"{marker}\n{body}" if body else marker


def import_talent_requests(db: Session, rows: list[dict], counts: Any) -> None:
    for row in rows:
        counts.read += 1
        v1_id = row.get("v1_id")
        email = str(row.get("email") or "").strip().lower()
        if v1_id is None or "@" not in email:
            counts.errors.append(f"talent request {v1_id}: missing V1 id or email")
            continue
        status = str(row.get("status") or "new")
        details = _text(row.get("details")) or _text(row.get("role")) or ""
        fields = {
            "status": status if status in TALENT_STATUSES else "new",
            "notes": _with_marker(row.get("notes"), v1_id),
        }
        current = db.scalar(
            select(TalentRequest).where(TalentRequest.notes.contains(_marker(v1_id)))
        )
        if current is None:
            db.add(
                TalentRequest(
                    company=_text(row.get("company"), 150) or "(not given)",
                    contact_name=_text(row.get("contact_name"), 120) or "(not given)",
                    email=email[:255],
                    role=_text(row.get("role"), 200) or "(not given)",
                    skills=_text(row.get("skills"), 500),
                    headcount=_text(row.get("headcount"), 20),
                    timeline=_text(row.get("timeline"), 30),
                    budget=_text(row.get("budget"), 30),
                    details=details,
                    **_stamps(row),
                    **fields,
                )
            )
            db.flush()
            counts.created += 1
        elif _v1_is_newer(row, current) and _apply(current, fields):
            db.flush()
            counts.updated += 1
        else:
            counts.skipped += 1


# --- Campus maps -------------------------------------------------------------


def _university(db: Session, row: dict) -> University | None:
    slug = str(row.get("university_slug") or "").strip()
    name = str(row.get("university") or "").strip()
    found = db.scalar(select(University).where(University.slug == slug)) if slug else None
    if found is None and name:
        found = db.scalar(select(University).where(University.name == name))
    return found


def import_campus_maps(db: Session, rows: list[dict], counts: Any) -> None:
    for row in rows:
        counts.read += 1
        university = _university(db, row)
        if university is None:
            counts.errors.append(f"campus map {row.get('university')!r}: university not found")
            continue
        lat, lng = row.get("latitude"), row.get("longitude")
        has_map = db.scalar(select(CampusMap.id).where(CampusMap.university_id == university.id))
        if has_map is None and lat is not None and lng is not None:
            db.add(
                CampusMap(
                    university_id=university.id,
                    center_lat_micro=to_micro(float(lat)),
                    center_lng_micro=to_micro(float(lng)),
                    zoom=DEFAULT_ZOOM,
                )
            )
            counts.created += 1

        for place in row.get("locations") or []:
            title = _text(place.get("name"), 160)
            if not title or place.get("latitude") is None or place.get("longitude") is None:
                counts.errors.append(f"campus point in {university.name!r}: missing name or position")
                continue
            exists = db.scalar(
                select(CampusInfo.id).where(
                    CampusInfo.university_id == university.id, CampusInfo.title == title
                )
            )
            if exists is not None:
                counts.skipped += 1
                continue
            category = (_text(place.get("category")) or "")[:30]
            db.add(
                CampusInfo(
                    university_id=university.id,
                    kind=CAMPUS_KIND,
                    title=title,
                    body=_text(place.get("description")) or "",
                    category=category or category_from_name(title) or DEFAULT_CATEGORY,
                    latitude_micro=to_micro(float(place["latitude"])),
                    longitude_micro=to_micro(float(place["longitude"])),
                    is_published=bool(place.get("is_active", True)),
                )
            )
            counts.created += 1
        db.flush()


# In run order: listings before the saves that point at them, providers before gigs.
NEWER_SECTIONS: tuple[tuple[str, Callable[[Session, list[dict], Any], None]], ...] = (
    ("discover", import_discover),
    ("discover_saves", import_discover_saves),
    ("discover_applications", import_discover_applications),
    ("gig_providers", import_gig_providers),
    ("gigs", import_gigs),
    ("gig_saves", import_gig_saves),
    ("gig_applications", import_gig_applications),
    ("talent_requests", import_talent_requests),
    ("campus_maps", import_campus_maps),
)

__all__ = ["CAMPUS_KIND", "NEWER_SECTIONS"]

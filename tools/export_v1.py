"""Read a V1 Postgres database and write the JSON shape the V2 importer expects.

    $env:V1_DATABASE_URL = "<V1 external Postgres URL>"
    $env:PRODGUARD_ALLOW = "1"   # a remote database is treated as production
    apps/api/.venv/Scripts/python.exe -m tools.export_v1 --out v1-export.json

This tool is **read-only**: it sets the transaction read-only before it queries
anything. It never imports V1's Flask app and never writes to V1.

The output is consumed by Admin -> Imports (dry run first) or by
``app.services.imports.v1.run_import``.

Sections: users, taxonomy, materials, questions and skills, and (since M8,
2026-12-23) Discover listings with saves and applications, gig providers, gigs with
saves and applications, talent requests and campus maps.

If a table is missing, that section is exported empty and the reason is listed in
``meta.warnings`` so the operator can see it before applying.
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import MetaData, Table, create_engine, select, text
from sqlalchemy.exc import NoSuchTableError, SQLAlchemyError

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

from tools.prodguard import guard  # noqa: E402

TABLES = (
    "user",
    "universities",
    "faculties",
    "departments",
    "courses",
    "materials",
    "cbt_questions",
    "skill_categories",
    "skills",
    "learning_paths",
    "learning_path_steps",
    "skill_courses",
    "course_modules",
    "lessons",
    # Added on V1 after the first export was written (M8): Discover, Gigs, talent
    # requests and campus maps. An older V1 without them exports those sections empty.
    "student_opportunities",
    "student_opportunity_saves",
    "student_opportunity_applications",
    "gig_providers",
    "gigs",
    "gig_saves",
    "gig_applications",
    "talent_requests",
    "campuses",
    "campus_locations",
)

# V1 talent-request statuses that V2 does not have, mapped to V2's nearest step.
_TALENT_STATUS = {
    "new": "new",
    "contacted": "contacted",
    "shortlisting": "qualified",
    "shortlist_sent": "qualified",
    "closed": "closed",
}

_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
# V1's seeded material PDFs live under app/static/materials and are not part of
# V2's web build. Keep those links working by pointing them at the V1 host that
# stays up after cutover, until the files are migrated (post-launch).
V1_PUBLIC_BASE = "https://v1.nelavista.com"


def _slug(value: str) -> str:
    cleaned = "".join(ch.lower() if ch.isalnum() else "-" for ch in (value or "").strip())
    while "--" in cleaned:
        cleaned = cleaned.replace("--", "-")
    return cleaned.strip("-") or "item"


def _get(row: dict, key: str, default: Any = None) -> Any:
    value = row.get(key, default)
    return default if value is None else value


def _absolute_v1_url(value: Any) -> str:
    """Turn a relative V1 /static path into a link that still works after cutover."""
    url = str(value or "").strip()
    if url.startswith("/static/"):
        return f"{V1_PUBLIC_BASE}{url}"
    if url.startswith("static/"):
        return f"{V1_PUBLIC_BASE}/{url}"
    return url


def _html_to_markdown(value: Any) -> str:
    """Convert the HTML V1 lessons store into the Markdown subset V2 renders.

    V2 deliberately parses a small Markdown subset rather than rendering HTML
    (no sanitiser in the bundle), so importing V1 HTML as-is would show raw tags.
    This handles the tags V1's lesson editor actually writes; unknown tags are
    stripped, never passed through.
    """
    text = str(value or "")
    if "<" not in text:
        return text.strip()

    text = re.sub(r"<\s*pre[^>]*>\s*<\s*code[^>]*>", "\n```\n", text, flags=re.I)
    text = re.sub(r"<\s*/\s*code\s*>\s*<\s*/\s*pre\s*>", "\n```\n", text, flags=re.I)
    text = re.sub(r"<\s*br\s*/?>", "\n", text, flags=re.I)
    for level in (1, 2, 3):
        text = re.sub(
            rf"<\s*h{level}[^>]*>", "\n" + "#" * level + " ", text, flags=re.I
        )
    text = re.sub(r"<\s*h[4-6][^>]*>", "\n### ", text, flags=re.I)
    text = re.sub(r"<\s*/\s*h[1-6]\s*>", "\n", text, flags=re.I)
    text = re.sub(r"<\s*li[^>]*>", "\n- ", text, flags=re.I)
    text = re.sub(
        r"<\s*/\s*(p|div|section|article|ul|ol|blockquote)\s*>", "\n", text, flags=re.I
    )
    text = re.sub(r"<\s*(strong|b)[^>]*>", "**", text, flags=re.I)
    text = re.sub(r"<\s*/\s*(strong|b)\s*>", "**", text, flags=re.I)
    text = re.sub(
        r'<\s*a[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a\s*>',
        r"[\2](\1)",
        text,
        flags=re.I | re.S,
    )
    text = re.sub(r"<\s*code[^>]*>", "`", text, flags=re.I)
    text = re.sub(r"<\s*/\s*code\s*>", "`", text, flags=re.I)
    text = re.sub(r"<\s*pre[^>]*>", "\n```\n", text, flags=re.I)
    text = re.sub(r"<\s*/\s*pre\s*>", "\n```\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text).replace("\xa0", " ")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _on(value: Any) -> bool:
    """True for a reflected boolean that is True/1; None and missing are off."""
    return value is True or value == 1


def _off(value: Any) -> bool:
    """True for a reflected boolean that is False/0; None is not off."""
    return value is False or value == 0


def _rows(conn, table: Table | None) -> list[dict]:
    if table is None:
        return []
    stmt = select(table)
    if "id" in table.c:
        stmt = stmt.order_by(table.c.id)
    return [dict(row) for row in conn.execute(stmt).mappings()]


def _tables(conn, warnings: list[str]) -> dict[str, Table | None]:
    found: dict[str, Table | None] = {}
    metadata = MetaData()
    for name in TABLES:
        try:
            found[name] = Table(name, metadata, autoload_with=conn)
        except NoSuchTableError:
            found[name] = None
            warnings.append(f"table {name!r} does not exist; its section is empty")
    return found


def _export_users(users: list[dict], warnings: list[str]) -> list[dict]:
    rows: list[dict] = []
    for row in users:
        if _on(row.get("is_deleted")):
            continue
        email = str(_get(row, "email", "")).strip().lower()
        if not email or "@" not in email:
            warnings.append(f"user {row.get('id')} has no usable email; skipped")
            continue
        rows.append(
            {
                "id": row.get("id"),
                "email": email,
                "username": _get(row, "username", email.split("@")[0]),
                "name": _get(row, "name", ""),
                "email_verified": bool(_get(row, "email_verified", True)),
                "university": _get(row, "university", ""),
                "department": _get(row, "department", ""),
                "level": _get(row, "level", ""),
                "password_hash": _get(row, "password_hash", ""),
            }
        )
    return rows


def _export_taxonomy(
    universities: list[dict],
    faculties: list[dict],
    departments: list[dict],
    courses: list[dict],
    warnings: list[str],
) -> list[dict]:
    fac_by_uni: dict[Any, list[dict]] = {}
    for row in faculties:
        fac_by_uni.setdefault(row.get("university_id"), []).append(row)
    dept_by_fac: dict[Any, list[dict]] = {}
    for row in departments:
        dept_by_fac.setdefault(row.get("faculty_id"), []).append(row)
    course_by_dept: dict[Any, list[dict]] = {}
    for row in courses:
        course_by_dept.setdefault(row.get("department_id"), []).append(row)

    export: list[dict] = []
    for uni in universities:
        name = str(_get(uni, "name", "")).strip()
        if not name:
            warnings.append(f"university {uni.get('id')} has no name; skipped")
            continue
        fac_rows = []
        for fac in sorted(fac_by_uni.get(uni.get("id"), []), key=lambda r: r.get("id") or 0):
            fac_name = str(_get(fac, "name", "")).strip()
            if not fac_name:
                continue
            dept_rows = []
            for dept in sorted(dept_by_fac.get(fac.get("id"), []), key=lambda r: r.get("id") or 0):
                dept_name = str(_get(dept, "name", "")).strip()
                if not dept_name:
                    continue
                course_rows = []
                for course in sorted(course_by_dept.get(dept.get("id"), []), key=lambda r: r.get("id") or 0):
                    code = str(_get(course, "code", "")).strip()
                    title = str(_get(course, "title", "")).strip()
                    if not code or not title:
                        continue
                    course_rows.append(
                        {
                            "code": code,
                            "title": title,
                            "level": str(_get(course, "level", "")).strip(),
                            "semester": _get(course, "semester", None),
                            "course_type": _get(course, "course_type", None),
                            "description": _get(course, "description", None),
                            "source": _get(course, "source", None),
                        }
                    )
                dept_rows.append({"name": dept_name, "courses": course_rows})
            fac_rows.append({"name": fac_name, "departments": dept_rows})
        export.append(
            {
                "name": name,
                "slug": str(_get(uni, "slug", "")) or _slug(name),
                "faculties": fac_rows,
            }
        )
    return export


def _context(
    row: dict,
    courses: dict[Any, dict],
    courses_by_code: dict[str, list[dict]],
    departments: dict[Any, dict],
    faculties: dict[Any, dict],
    universities: dict[Any, dict],
) -> dict[str, str]:
    course = courses.get(row.get("course_id"))
    if course is None:
        code = str(_get(row, "course_code", "")).strip().lower()
        candidates = courses_by_code.get(code, [])
        for candidate in candidates:
            dept = departments.get(candidate.get("department_id"))
            fac = faculties.get(dept.get("faculty_id")) if dept else None
            uni = universities.get(fac.get("university_id")) if fac else None
            if row.get("department") and dept and dept.get("name") != row.get("department"):
                continue
            if row.get("university") and uni and uni.get("name") != row.get("university"):
                continue
            course = candidate
            break
        if course is None and candidates:
            course = candidates[0]
    if course:
        dept = departments.get(course.get("department_id"))
        fac = faculties.get(dept.get("faculty_id")) if dept else None
        uni = universities.get(fac.get("university_id")) if fac else None
        return {
            "course_code": str(_get(course, "code", "")).strip(),
            "level": str(_get(course, "level", "")).strip(),
            "department": str(_get(dept or {}, "name", "")).strip(),
            "university": str(_get(uni or {}, "name", "")).strip(),
        }
    return {
        "course_code": str(_get(row, "course_code", "")).strip(),
        "level": str(_get(row, "level", "")).strip(),
        "department": str(_get(row, "department", "")).strip(),
        "university": str(_get(row, "university", "")).strip(),
    }


# The OpenStax OER chapters were seeded with the course code in ``course_type``
# and an empty ``course_code``. Recover it, but only when the value looks like a
# course code, so the ``CORE`` value the other materials carry is never read as one.
_COURSE_CODE_RE = re.compile(r"^[A-Z]{2,5}\d{3}$")


def _with_course_code(row: dict) -> dict:
    """Return ``row`` with a usable ``course_code``, falling back to ``course_type``."""
    if str(_get(row, "course_code", "")).strip():
        return row
    candidate = re.sub(r"\s+", "", str(_get(row, "course_type", "")).strip().upper())
    if not _COURSE_CODE_RE.match(candidate):
        return row
    return {**row, "course_code": candidate}


def _export_materials(
    materials: list[dict],
    courses: dict[Any, dict],
    courses_by_code: dict[str, list[dict]],
    departments: dict[Any, dict],
    faculties: dict[Any, dict],
    universities: dict[Any, dict],
    warnings: list[str],
) -> list[dict]:
    rows: list[dict] = []
    static_count = 0
    for row in materials:
        if _off(row.get("is_approved")):
            continue
        title = str(_get(row, "title", "")).strip()
        context = _context(
            _with_course_code(row),
            courses,
            courses_by_code,
            departments,
            faculties,
            universities,
        )
        url = _absolute_v1_url(
            _get(row, "file_url", "") or _get(row, "external_url", "")
        )
        if url.startswith(V1_PUBLIC_BASE):
            static_count += 1
        if not title:
            warnings.append(f"material {row.get('id')} has no title; skipped")
            continue
        if not context["course_code"]:
            warnings.append(f"material {row.get('id')} has no course code; skipped")
            continue
        if not url:
            warnings.append(f"material {row.get('id')} has no file URL; skipped")
            continue
        rows.append(
            {
                "title": title,
                "file_url": url,
                **context,
            }
        )
    if static_count:
        warnings.append(
            f"{static_count} materials point at V1's /static files and were rewritten "
            f"to {V1_PUBLIC_BASE}/static/...; keep V1 running until those files are migrated"
        )
    return rows


def _option_rows(raw: Any) -> list[dict]:
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except ValueError:
            return []
    if not isinstance(raw, list):
        return []
    rows: list[dict] = []
    for index, option in enumerate(raw):
        key = _LETTERS[index] if index < len(_LETTERS) else str(index + 1)
        if isinstance(option, dict):
            text = option.get("text") or option.get("label") or option.get("value") or ""
            key = str(option.get("key") or key)
        else:
            text = str(option)
        rows.append({"key": key, "text": str(text)})
    return rows


def _export_questions(
    questions: list[dict],
    courses: dict[Any, dict],
    courses_by_code: dict[str, list[dict]],
    departments: dict[Any, dict],
    faculties: dict[Any, dict],
    universities: dict[Any, dict],
    warnings: list[str],
) -> list[dict]:
    rows: list[dict] = []
    for row in questions:
        if _off(row.get("is_active")):
            continue
        if str(_get(row, "question_type", "cbt")).lower() != "cbt":
            continue
        prompt = str(_get(row, "question_text", "")).strip()
        options = _option_rows(row.get("options_json"))
        index = row.get("correct_index")
        context = _context(
            row, courses, courses_by_code, departments, faculties, universities
        )
        if not prompt or not options or not context["course_code"]:
            warnings.append(f"question {row.get('id')} is incomplete; skipped")
            continue
        if not isinstance(index, int) or not (0 <= index < len(options)):
            warnings.append(f"question {row.get('id')} has no valid correct_index; skipped")
            continue
        rows.append(
            {
                "prompt": prompt,
                "options": options,
                "correct_key": options[index]["key"],
                "explanation": _get(row, "explanation", ""),
                "difficulty": str(_get(row, "difficulty", "medium") or "medium"),
                **context,
            }
        )
    return rows


def _export_skills(
    categories: list[dict],
    skills: list[dict],
    paths: list[dict],
    steps: list[dict],
    skill_courses: list[dict],
    modules: list[dict],
    lessons: list[dict],
    warnings: list[str],
) -> list[dict]:
    category_name = {row.get("id"): _get(row, "name", "General") for row in categories}
    path_by_skill = {row.get("skill_id"): row for row in paths}
    steps_by_path: dict[Any, list[dict]] = {}
    for row in steps:
        steps_by_path.setdefault(row.get("path_id"), []).append(row)
    modules_by_course: dict[Any, list[dict]] = {}
    for row in modules:
        modules_by_course.setdefault(row.get("course_id"), []).append(row)
    lessons_by_module: dict[Any, list[dict]] = {}
    for row in lessons:
        lessons_by_module.setdefault(row.get("module_id"), []).append(row)
    courses_by_skill: dict[Any, list[dict]] = {}
    for row in skill_courses:
        courses_by_skill.setdefault(row.get("skill_id"), []).append(row)

    used_lesson_slugs: set[str] = set()
    converted_html = 0

    def add_lessons(target: list[dict], course_ids: list[Any]) -> None:
        nonlocal converted_html
        for course_id in course_ids:
            mods = sorted(modules_by_course.get(course_id, []), key=lambda r: r.get("order") or 0)
            for module in mods:
                for lesson in sorted(
                    lessons_by_module.get(module.get("id"), []), key=lambda r: r.get("order") or 0
                ):
                    if _off(lesson.get("is_published")):
                        continue
                    title = str(_get(lesson, "title", "")).strip()
                    if not title:
                        continue
                    slug = _slug(str(_get(lesson, "slug", "")) or title)
                    candidate = slug
                    suffix = 1
                    while candidate in used_lesson_slugs:
                        suffix += 1
                        candidate = f"{slug}-{suffix}"
                    used_lesson_slugs.add(candidate)
                    raw_body = str(_get(lesson, "content", ""))
                    if "<" in raw_body:
                        converted_html += 1
                    target.append(
                        {
                            "slug": candidate,
                            "title": title,
                            "body_md": _html_to_markdown(raw_body),
                        }
                    )

    export: list[dict] = []
    for skill in skills:
        if _off(skill.get("is_published")):
            continue
        name = str(_get(skill, "name", "")).strip()
        slug = _slug(str(_get(skill, "slug", "")) or name)
        if not name or not slug:
            warnings.append(f"skill {skill.get('id')} has no name; skipped")
            continue
        path = path_by_skill.get(skill.get("id")) or {}
        path_steps = sorted(steps_by_path.get(path.get("id"), []), key=lambda r: r.get("order") or 0)
        course_ids = [
            step.get("course_id")
            for step in path_steps
            if step.get("step_type") == "course" and step.get("course_id")
        ]
        if not course_ids:
            courses = sorted(
                courses_by_skill.get(skill.get("id"), []),
                key=lambda r: r.get("order") or 0,
            )
            course_ids = [
                row.get("id") for row in courses if not _off(row.get("is_published"))
            ]
        lesson_rows: list[dict] = []
        add_lessons(lesson_rows, course_ids)
        export.append(
            {
                "slug": slug,
                "name": name,
                "category": category_name.get(skill.get("category_id"), "General"),
                "description": _get(skill, "description", "") or _get(skill, "tagline", ""),
                "paths": [
                    {
                        "slug": f"{slug}-path",
                        "title": _get(path, "title", f"{name}: learning path"),
                        "summary": _get(path, "description", "") or _get(skill, "description", ""),
                        "level": str(_get(skill, "level", "beginner") or "beginner"),
                        "lessons": lesson_rows,
                    }
                ],
            }
        )
    if converted_html:
        warnings.append(
            f"{converted_html} V1 lessons were HTML; converted to the Markdown subset V2 renders"
        )
    return export


# --- newer V1 data (M8): Discover, Gigs, talent requests, campus maps ----------
#
# Rows that point at a student carry the student's email, not V1's user id: the
# importer finds the V2 account by email, exactly as the users section creates it.
# A save or application by a student who is not exported (deleted, no email) is
# dropped here with a warning, so the importer never sees an unplaceable row.


def _iso(value: Any) -> str | None:
    """A date or datetime as ISO 8601; V1 stores naive UTC datetimes."""
    if value is None or value == "":
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _json_list(raw: Any) -> list[str]:
    """V1 keeps list columns as JSON text; a bad value is an empty list, not a crash."""
    if raw is None or raw == "":
        return []
    value = raw
    if isinstance(raw, str):
        try:
            value = json.loads(raw)
        except ValueError:
            return []
    if not isinstance(value, list):
        return []
    return [str(item) for item in value if str(item).strip()]


def _bool(value: Any) -> bool:
    return _on(value)


def _export_discover(
    opportunities: list[dict], emails: dict[Any, str], warnings: list[str]
) -> list[dict]:
    rows: list[dict] = []
    for row in opportunities:
        slug = str(_get(row, "slug", "")).strip()
        title = str(_get(row, "title", "")).strip()
        if not slug or not title:
            warnings.append(f"student opportunity {row.get('id')} has no slug or title; skipped")
            continue
        category = str(_get(row, "category", "other")) or "other"
        rows.append(
            {
                "slug": slug,
                "title": title,
                "organization": str(_get(row, "organization", "")).strip(),
                "summary": row.get("summary"),
                "description": row.get("description"),
                "eligibility": row.get("eligibility"),
                "benefits": row.get("benefits"),
                "requirements": row.get("requirements"),
                "application_steps": row.get("application_steps"),
                "eligible_summary": row.get("eligible_summary"),
                "category": category,
                "extra_categories": [
                    c for c in _json_list(row.get("categories_json")) if c != category
                ],
                "disciplines": _json_list(row.get("disciplines_json")),
                "levels": _json_list(row.get("levels_json")),
                "tags": _json_list(row.get("tags_json")),
                "location_scope": str(_get(row, "location_scope", "nigeria")) or "nigeria",
                "location": row.get("location"),
                "delivery_format": row.get("delivery_format"),
                "opens_at": _iso(row.get("opens_at")),
                "deadline": _iso(row.get("deadline")),
                "is_rolling": _bool(row.get("is_rolling")),
                "deadline_note": row.get("deadline_note"),
                "manually_closed": _bool(row.get("manually_closed")),
                "application_url": row.get("application_url"),
                "official_website": row.get("official_website"),
                "source_url": row.get("source_url"),
                "is_partner": _bool(row.get("is_partner")),
                "partner_note": row.get("partner_note"),
                "verification_status": str(_get(row, "verification_status", "unverified")),
                "verified_at": _iso(row.get("verified_at")),
                "verified_by_email": emails.get(row.get("verified_by_id")),
                "last_checked_at": _iso(row.get("last_checked_at")),
                "verification_notes": row.get("verification_notes"),
                "is_published": _bool(row.get("is_published")),
                "featured": _bool(row.get("featured")),
                "is_archived": _bool(row.get("is_archived")),
                "published_at": _iso(row.get("published_at")),
                "created_by_email": emails.get(row.get("created_by_id")),
                "created_at": _iso(row.get("created_at")),
                "updated_at": _iso(row.get("updated_at")),
                # V1 PR #44 fields V2 does not store yet (M7). Exported now so the
                # file is complete; the importer ignores them until M7 adds columns.
                "deadline_time": row.get("deadline_time"),
                "keep_when_closed": _bool(row.get("keep_when_closed")),
                "funding_type": row.get("funding_type"),
                "funding_amount_min": row.get("funding_amount_min"),
                "funding_amount_max": row.get("funding_amount_max"),
                "funding_currency": row.get("funding_currency"),
                "funding_note": row.get("funding_note"),
            }
        )
    return rows


def _export_links(
    rows_in: list[dict],
    *,
    parent_slugs: dict[Any, str],
    parent_key: str,
    slug_key: str,
    time_key: str,
    emails: dict[Any, str],
    label: str,
    warnings: list[str],
    extra: tuple[str, ...] = (),
) -> list[dict]:
    """Saves and "I applied" records, keyed by student email and listing slug."""
    rows: list[dict] = []
    dropped = 0
    for row in rows_in:
        email = emails.get(row.get("user_id"))
        slug = parent_slugs.get(row.get(parent_key))
        if not email or not slug:
            dropped += 1
            continue
        item = {"user_email": email, slug_key: slug, time_key: _iso(row.get(time_key))}
        for key in extra:
            item[key] = row.get(key)
        rows.append(item)
    if dropped:
        warnings.append(
            f"{dropped} {label} belong to a student or listing that is not exported; skipped"
        )
    return rows


def _export_gig_providers(providers: list[dict]) -> list[dict]:
    rows: list[dict] = []
    for row in providers:
        slug = str(_get(row, "slug", "")).strip()
        if not slug:
            continue
        config = row.get("config_json")
        if isinstance(config, str):
            try:
                config = json.loads(config or "{}")
            except ValueError:
                config = {}
        rows.append(
            {
                "slug": slug,
                "name": str(_get(row, "name", slug)),
                "kind": str(_get(row, "kind", "api")),
                "adapter": str(_get(row, "adapter", "manual")),
                "api_base_url": row.get("api_base_url"),
                "auth_method": str(_get(row, "auth_method", "none")),
                "auth_param": row.get("auth_param"),
                # The NAME of an environment variable, never a key.
                "credentials_env": row.get("credentials_env"),
                "config": config if isinstance(config, dict) else {},
                "website_url": row.get("website_url"),
                "terms_url": row.get("terms_url"),
                "redistribution_basis": row.get("redistribution_basis"),
                "redistribution_confirmed": _bool(row.get("redistribution_confirmed")),
                "attribution_text": row.get("attribution_text"),
                "enabled": _bool(row.get("enabled")),
                "auto_publish": _bool(row.get("auto_publish")),
                "sync_frequency_minutes": _get(row, "sync_frequency_minutes", 360),
                "stale_after_hours": _get(row, "stale_after_hours", 72),
            }
        )
    return rows


def _export_gigs(
    gigs: list[dict],
    provider_slugs: dict[Any, str],
    emails: dict[Any, str],
    warnings: list[str],
) -> list[dict]:
    slug_by_id = {row.get("id"): row.get("slug") for row in gigs}
    rows: list[dict] = []
    for row in gigs:
        slug = str(_get(row, "slug", "")).strip()
        provider = provider_slugs.get(row.get("provider_id"))
        if not slug or not provider:
            warnings.append(f"gig {row.get('id')} has no slug or provider; skipped")
            continue
        rows.append(
            {
                "slug": slug,
                "provider_slug": provider,
                "source_gig_id": row.get("source_gig_id"),
                "origin": str(_get(row, "origin", "external")),
                "title": str(_get(row, "title", "")).strip(),
                "organization": str(_get(row, "organization", "")).strip(),
                "organization_logo_url": row.get("organization_logo_url"),
                "summary": row.get("summary"),
                "description": row.get("description"),
                "requirements": row.get("requirements"),
                "eligibility": row.get("eligibility"),
                "category": str(_get(row, "category", "other")) or "other",
                "skills": _json_list(row.get("skills_json")),
                "pay_min": row.get("pay_min"),
                "pay_max": row.get("pay_max"),
                "currency": row.get("currency"),
                "pay_type": str(_get(row, "pay_type", "not_stated")),
                "pay_text": row.get("pay_text"),
                "work_type": row.get("work_type"),
                "location_type": str(_get(row, "location_type", "remote")),
                "location": row.get("location"),
                "application_url": row.get("application_url"),
                "source_url": row.get("source_url"),
                "external_reference": row.get("external_reference"),
                "posted_at": _iso(row.get("posted_at")),
                "deadline": _iso(row.get("deadline")),
                "source_status": str(_get(row, "source_status", "UNKNOWN")),
                "status_override": row.get("status_override"),
                "last_verified_at": _iso(row.get("last_verified_at")),
                "last_synced_at": _iso(row.get("last_synced_at")),
                "last_seen_at": _iso(row.get("last_seen_at")),
                "closed_at": _iso(row.get("closed_at")),
                "dedupe_key": row.get("dedupe_key"),
                "duplicate_of_slug": slug_by_id.get(row.get("duplicate_of_id")),
                "locked_fields": _json_list(row.get("locked_fields_json")),
                "is_published": _bool(row.get("is_published")),
                "featured": _bool(row.get("featured")),
                "is_archived": _bool(row.get("is_archived")),
                "removed_reason": row.get("removed_reason"),
                "verified_by_email": emails.get(row.get("verified_by_id")),
                "created_by_email": emails.get(row.get("created_by_id")),
                "published_at": _iso(row.get("published_at")),
                "created_at": _iso(row.get("created_at")),
                "updated_at": _iso(row.get("updated_at")),
            }
        )
    return rows


def _talent_details(row: dict) -> str:
    """V2's request has fewer fields than V1's. Keep every V1 answer in the details,
    so ops reading the request in V2 sees what the employer actually wrote."""
    body = str(_get(row, "details", "")).strip()
    extras = [
        ("What they need", row.get("need_summary")),
        ("Contact's job title", row.get("job_title")),
        ("Company website", row.get("company_website")),
        ("Country", row.get("country")),
        ("Category", row.get("category")),
        ("Engagement", row.get("engagement_type")),
        ("Time zone", row.get("timezone")),
        ("Started from profile", row.get("profile_ref")),
    ]
    lines = [f"{label}: {str(value).strip()}" for label, value in extras if str(value or "").strip()]
    if not lines:
        return body
    block = "From the V1 request form:\n" + "\n".join(lines)
    return f"{body}\n\n{block}" if body else block


def _export_talent_requests(requests: list[dict], warnings: list[str]) -> list[dict]:
    rows: list[dict] = []
    for row in requests:
        email = str(_get(row, "work_email", "")).strip().lower()
        if "@" not in email:
            warnings.append(f"talent request {row.get('id')} has no usable email; skipped")
            continue
        status = str(_get(row, "status", "new"))
        mapped = _TALENT_STATUS.get(status, "new")
        if mapped != status:
            warnings.append(f"talent request {row.get('id')}: V1 status {status!r} imported as {mapped!r}")
        rows.append(
            {
                "v1_id": row.get("id"),
                "company": str(_get(row, "company_name", "")).strip(),
                "contact_name": str(_get(row, "contact_name", "")).strip(),
                "email": email,
                "role": str(_get(row, "need_summary", "")).strip(),
                "skills": row.get("skills"),
                "headcount": row.get("headcount"),
                "timeline": row.get("start_window"),
                "budget": row.get("budget_range"),
                "details": _talent_details(row),
                "status": mapped,
                "notes": row.get("admin_notes"),
                "created_at": _iso(row.get("created_at")),
                "updated_at": _iso(row.get("updated_at")),
            }
        )
    return rows


def _export_campus_maps(
    campuses: list[dict],
    locations: list[dict],
    universities: dict[Any, dict],
    warnings: list[str],
) -> list[dict]:
    by_campus: dict[Any, list[dict]] = {}
    for row in locations:
        by_campus.setdefault(row.get("campus_id"), []).append(row)
    images = 0
    rows: list[dict] = []
    for campus in campuses:
        uni = universities.get(campus.get("university_id"))
        if not uni:
            warnings.append(f"campus {campus.get('id')} has no university; skipped")
            continue
        name = str(_get(uni, "name", "")).strip()
        places = []
        for place in sorted(by_campus.get(campus.get("id"), []), key=lambda r: r.get("id") or 0):
            title = str(_get(place, "name", "")).strip()
            lat, lng = place.get("latitude"), place.get("longitude")
            if not title or lat is None or lng is None:
                warnings.append(f"campus location {place.get('id')} has no name or position; skipped")
                continue
            if place.get("image_path"):
                images += 1
            places.append(
                {
                    "name": title,
                    "category": place.get("category"),
                    "description": place.get("description"),
                    "latitude": float(lat),
                    "longitude": float(lng),
                    "is_active": not _off(place.get("is_active")),
                }
            )
        rows.append(
            {
                "university": name,
                "university_slug": str(_get(uni, "slug", "")) or _slug(name),
                "campus": str(_get(campus, "name", "Main Campus")),
                "latitude": campus.get("latitude"),
                "longitude": campus.get("longitude"),
                "locations": places,
            }
        )
    if images:
        warnings.append(
            f"{images} campus locations have a photo on V1; V2 map points have no photo, "
            "so the photos are not exported"
        )
    return rows


def build_export(conn, warnings: list[str]) -> dict:
    tables = _tables(conn, warnings)
    users = _rows(conn, tables["user"])
    universities = _rows(conn, tables["universities"])
    faculties = _rows(conn, tables["faculties"])
    departments = _rows(conn, tables["departments"])
    courses = _rows(conn, tables["courses"])
    materials = _rows(conn, tables["materials"])
    questions = _rows(conn, tables["cbt_questions"])
    categories = _rows(conn, tables["skill_categories"])
    skills = _rows(conn, tables["skills"])
    paths = _rows(conn, tables["learning_paths"])
    steps = _rows(conn, tables["learning_path_steps"])
    skill_courses = _rows(conn, tables["skill_courses"])
    modules = _rows(conn, tables["course_modules"])
    lessons = _rows(conn, tables["lessons"])

    course_by_id = {row.get("id"): row for row in courses}
    courses_by_code: dict[str, list[dict]] = {}
    for row in courses:
        code = str(row.get("code") or "").strip().lower()
        if code:
            courses_by_code.setdefault(code, []).append(row)
    dept_by_id = {row.get("id"): row for row in departments}
    fac_by_id = {row.get("id"): row for row in faculties}
    uni_by_id = {row.get("id"): row for row in universities}

    exported_users = _export_users(users, warnings)
    emails = {row["id"]: row["email"] for row in exported_users if row.get("id") is not None}

    opportunities = _rows(conn, tables["student_opportunities"])
    opportunity_slugs = {row.get("id"): row.get("slug") for row in opportunities if row.get("slug")}
    providers = _rows(conn, tables["gig_providers"])
    provider_slugs = {row.get("id"): row.get("slug") for row in providers if row.get("slug")}
    gigs = _rows(conn, tables["gigs"])
    gig_slugs = {row.get("id"): row.get("slug") for row in gigs if row.get("slug")}

    data = {
        "users": exported_users,
        "taxonomy": _export_taxonomy(universities, faculties, departments, courses, warnings),
        "materials": _export_materials(
            materials,
            course_by_id,
            courses_by_code,
            dept_by_id,
            fac_by_id,
            uni_by_id,
            warnings,
        ),
        "questions": _export_questions(
            questions,
            course_by_id,
            courses_by_code,
            dept_by_id,
            fac_by_id,
            uni_by_id,
            warnings,
        ),
        "skills": _export_skills(
            categories, skills, paths, steps, skill_courses, modules, lessons, warnings
        ),
        "discover": _export_discover(opportunities, emails, warnings),
        "discover_saves": _export_links(
            _rows(conn, tables["student_opportunity_saves"]),
            parent_slugs=opportunity_slugs,
            parent_key="opportunity_id",
            slug_key="opportunity_slug",
            time_key="created_at",
            emails=emails,
            label="Discover saves",
            warnings=warnings,
        ),
        "discover_applications": _export_links(
            _rows(conn, tables["student_opportunity_applications"]),
            parent_slugs=opportunity_slugs,
            parent_key="opportunity_id",
            slug_key="opportunity_slug",
            time_key="applied_at",
            emails=emails,
            label="Discover applications",
            warnings=warnings,
            extra=("source",),
        ),
        "gig_providers": _export_gig_providers(providers),
        "gigs": _export_gigs(gigs, provider_slugs, emails, warnings),
        "gig_saves": _export_links(
            _rows(conn, tables["gig_saves"]),
            parent_slugs=gig_slugs,
            parent_key="gig_id",
            slug_key="gig_slug",
            time_key="created_at",
            emails=emails,
            label="gig saves",
            warnings=warnings,
        ),
        "gig_applications": _export_links(
            _rows(conn, tables["gig_applications"]),
            parent_slugs=gig_slugs,
            parent_key="gig_id",
            slug_key="gig_slug",
            time_key="applied_at",
            emails=emails,
            label="gig applications",
            warnings=warnings,
            extra=("source",),
        ),
        "talent_requests": _export_talent_requests(
            _rows(conn, tables["talent_requests"]), warnings
        ),
        "campus_maps": _export_campus_maps(
            _rows(conn, tables["campuses"]),
            _rows(conn, tables["campus_locations"]),
            uni_by_id,
            warnings,
        ),
    }
    data["meta"] = {
        "source": "v1",
        "exported_at": datetime.now(UTC).isoformat(),
        "counts": {section: len(rows) for section, rows in data.items()},
        "warnings": warnings,
    }
    return data


def export_database(database_url: str) -> dict:
    engine = create_engine(database_url, future=True)
    warnings: list[str] = []
    try:
        with engine.connect() as conn:
            # Read-only at the database level, not just by convention.
            if engine.dialect.name == "postgresql":
                conn.execute(text("SET TRANSACTION READ ONLY"))
            elif engine.dialect.name == "sqlite":
                conn.execute(text("PRAGMA query_only = ON"))
            return build_export(conn, warnings)
    finally:
        engine.dispose()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export V1 data for the V2 importer.")
    parser.add_argument(
        "--database-url",
        default=os.environ.get("V1_DATABASE_URL", ""),
        help="V1 Postgres URL (default: V1_DATABASE_URL).",
    )
    parser.add_argument("--out", default="v1-export.json", help="Output JSON path.")
    parser.add_argument(
        "--i-know-this-is-production",
        action="store_true",
        help=argparse.SUPPRESS,
    )
    args = parser.parse_args(argv)

    if not args.database_url:
        parser.error("set V1_DATABASE_URL or pass --database-url")

    guard("export_v1", database_url=args.database_url)
    try:
        data = export_database(args.database_url)
    except SQLAlchemyError as exc:
        sys.stderr.write(f"Could not read V1: {type(exc).__name__}: {exc}\n")
        return 2

    out = Path(args.out)
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False, default=str), encoding="utf-8")
    counts = data["meta"]["counts"]
    print(f"Wrote {out} ({', '.join(f'{k}={v}' for k, v in counts.items())})")
    for warning in data["meta"]["warnings"][:20]:
        print(f"warning: {warning}")
    if len(data["meta"]["warnings"]) > 20:
        print(f"... and {len(data['meta']['warnings']) - 20} more warnings")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

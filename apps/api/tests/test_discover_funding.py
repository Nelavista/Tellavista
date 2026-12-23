"""M7: V1 PR #44 on Discover. Funding (type, class, amount, currency, note), the
organiser's closing time, the 14-day countdown, closed programmes kept for reference,
duplicate detection, the funding filter and the reviewed funding listings.
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from factories import make_ops, make_user
from sqlalchemy import select

from app.core.security import create_access_token
from app.models.discover import StudentOpportunity
from app.seed import student_opportunities as seed
from app.services.discover import catalog


def _headers(user) -> dict:
    token = create_access_token(user.id, user.role.code if user.role else None)
    return {"Authorization": f"Bearer {token}"}


def _opp(**kw) -> StudentOpportunity:
    now = datetime.now(UTC)
    base = dict(
        slug="org-thing",
        title="Thing",
        organization="Org",
        category="grant",
        location_scope="nigeria",
        verification_status="verified",
        is_published=True,
        featured=False,
        is_rolling=False,
        is_partner=False,
        manually_closed=False,
        is_archived=False,
        keep_when_closed=False,
        application_url="https://example.org/apply",
        source_url="https://example.org/news",
        deadline=catalog.today_wat() + timedelta(days=60),
        verified_at=now,
        last_checked_at=now,
        published_at=now,
    )
    base.update(kw)
    return StudentOpportunity(**base)


def _add(db, **kw) -> StudentOpportunity:
    row = _opp(**kw)
    db.add(row)
    db.flush()
    return row


# ---------------------------------------------------------------- funding text


@pytest.mark.parametrize(
    ("kw", "amount"),
    [
        ({"funding_amount_max": 50_000_000, "funding_currency": "NGN"}, "Up to ₦50 million"),
        ({"funding_amount_min": 5_000, "funding_currency": "USD"}, "From US$5,000"),
        (
            {"funding_amount_min": 1_000, "funding_amount_max": 2_500, "funding_currency": "EUR"},
            "€1,000 to €2,500",
        ),
        ({"funding_amount_min": 1_250_000, "funding_amount_max": 1_250_000, "funding_currency": "USD"},
         "US$1.25 million"),
        ({}, None),
    ],
)
def test_funding_amount_reads_like_a_person_wrote_it(kw, amount) -> None:
    funding = catalog.funding_for(_opp(funding_type="grant", **kw))
    assert funding is not None and funding["amount_text"] == amount


@pytest.mark.parametrize(
    ("ftype", "cls", "label", "equity", "repay"),
    [
        ("grant", "non_dilutive", "No equity, no repayment", False, False),
        ("equity_investment", "dilutive", "Takes equity", True, False),
        ("loan", "debt", "Must be repaid", False, True),
    ],
)
def test_the_type_decides_equity_and_repayment(ftype, cls, label, equity, repay) -> None:
    funding = catalog.funding_for(_opp(funding_type=ftype))
    assert funding["funding_class"] == cls and funding["class_label"] == label
    assert funding["equity_required"] is equity and funding["repayment_required"] is repay


def test_no_funding_type_means_no_funding_block() -> None:
    assert catalog.funding_for(_opp()) is None
    assert catalog.funding_for(_opp(funding_type="made_up")) is None


def test_search_finds_funding_words() -> None:
    opp = _opp(funding_type="grant", funding_amount_max=10_000, funding_currency="USD")
    assert catalog.matches_search(opp, "equity-free")
    assert catalog.matches_search(opp, "funding")
    assert not catalog.matches_search(_opp(), "funding")


# ---------------------------------------------------------------- deadlines


def test_the_closing_time_closes_the_listing_on_the_deadline_day() -> None:
    today = catalog.today_wat()
    opp = _opp(deadline=today, deadline_time="18:00")
    # 17:59 WAT is 16:59 UTC; 18:01 WAT is 17:01 UTC.
    before = datetime(today.year, today.month, today.day, 16, 59, tzinfo=UTC)
    after = datetime(today.year, today.month, today.day, 17, 1, tzinfo=UTC)
    assert catalog.compute_status(opp, today=today, now=before) == "closing_soon"
    assert catalog.compute_status(opp, today=today, now=after) == "closed"
    # Without a closing time the whole day still counts as open.
    assert catalog.compute_status(_opp(deadline=today), today=today, now=after) == "closing_soon"


def test_days_left_is_given_only_while_open() -> None:
    today = catalog.today_wat()
    assert catalog.days_left(_opp(deadline=today + timedelta(days=3)), today) == 3
    assert catalog.days_left(_opp(deadline=today - timedelta(days=1)), today) is None
    assert catalog.days_left(_opp(deadline=None, is_rolling=True), today) is None


def test_a_closed_programme_can_be_published_as_a_kept_record() -> None:
    past = catalog.today_wat() - timedelta(days=10)
    closed = _opp(deadline=past)
    assert any("Keep as a closed record" in p for p in catalog.publish_problems(closed))
    assert catalog.publish_problems(_opp(deadline=past, keep_when_closed=True)) == []
    # Kept records never show as open, and an archived one is still not publishable.
    assert catalog.compute_status(_opp(deadline=past, keep_when_closed=True)) == "closed"
    assert catalog.publish_problems(_opp(deadline=past, keep_when_closed=True, is_archived=True))


# ---------------------------------------------------------------- validation


def test_ops_fields_are_validated(db) -> None:
    opp = _opp()
    errors = catalog.apply_fields(
        db,
        opp,
        {"funding_amount_max": "5,000,000", "deadline_time": "25:00", "funding_currency": "XYZ"},
        partial=True,
    )
    assert opp.funding_amount_max == 5_000_000  # commas are fine
    assert "Closing time must be HH:MM (24-hour, WAT)." in errors
    assert "Unknown currency: XYZ." in errors
    assert any("Pick the funding type" in e for e in errors)

    errors = catalog.apply_fields(
        db,
        _opp(),
        {
            "funding_type": "grant",
            "funding_currency": "ngn",
            "funding_amount_min": 9,
            "funding_amount_max": 3,
        },
        partial=True,
    )
    assert errors == ["Minimum amount is more than the maximum."]


def test_duplicates_are_found_by_link_or_by_title_without_the_year(db) -> None:
    first = _add(db, slug="tef-2026", title="TEF Entrepreneurship Programme 2026",
                 application_url="https://tefconnect.com/apply/")
    by_title = _opp(slug="new-1", title="TEF Entrepreneurship Programme 2027",
                    application_url="https://elsewhere.example/apply")
    by_link = _opp(slug="new-2", title="Something else", application_url="https://TEFconnect.com/apply")
    unrelated = _opp(slug="new-3", title="Hult Prize", application_url="https://hult.example")
    assert catalog.find_duplicate(db, by_title) is first
    assert catalog.find_duplicate(db, by_link) is first
    assert catalog.find_duplicate(db, unrelated) is None
    assert catalog.find_duplicate(db, first) is None  # a listing is not its own duplicate


# ---------------------------------------------------------------- API


def test_the_feed_carries_funding_and_filters_by_class(api) -> None:
    client, db = api
    student = make_user(db)
    _add(db, slug="grant", title="Grant", funding_type="grant",
         funding_amount_max=50_000_000, funding_currency="NGN")
    _add(db, slug="vc", title="Venture", funding_type="equity_investment",
         funding_amount_max=1_000_000, funding_currency="USD", funding_note="10% equity")
    _add(db, slug="plain", title="Plain fellowship", category="fellowship")

    body = client.get("/v1/discover", headers=_headers(student)).json()
    cards = {c["slug"]: c for c in body["opportunities"]}
    assert cards["grant"]["funding"]["amount_text"] == "Up to ₦50 million"
    assert cards["vc"]["funding"]["class_label"] == "Takes equity"
    assert cards["vc"]["funding"]["note"] == "10% equity"
    assert cards["plain"]["funding"] is None
    assert cards["plain"]["days_left"] == 60

    def slugs(query: str) -> set[str]:
        res = client.get(f"/v1/discover?{query}", headers=_headers(student))
        assert res.status_code == 200, res.text
        return {c["slug"] for c in res.json()["opportunities"]}

    assert slugs("funding=any") == {"grant", "vc"}
    assert slugs("funding=non_dilutive") == {"grant"}
    assert slugs("funding=dilutive") == {"vc"}
    assert slugs("funding=debt") == set()
    assert client.get("/v1/discover?funding=free", headers=_headers(student)).status_code == 422


def test_ops_create_records_funding_and_warns_of_a_duplicate(api) -> None:
    client, db = api
    ops = make_ops(db)
    h = _headers(ops)
    _add(db, slug="existing", title="ACT Foundation Grant 2026", organization="ACT Foundation")

    form = {
        "title": "ACT Foundation Grant 2027",
        "organization": "ACT Foundation",
        "category": "grant",
        "deadline": (catalog.today_wat() + timedelta(days=90)).isoformat(),
        "deadline_time": "23:59",
        "application_url": "https://act.example.org/apply",
        "source_url": "https://act.example.org/news",
        "funding_type": "grant",
        "funding_amount_max": 20_000_000,
        "funding_currency": "NGN",
        "funding_note": "Paid in two tranches",
    }
    res = client.post("/v1/ops/discover", headers=h, json=form)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["funding_type"] == "grant" and body["funding_amount_max"] == 20_000_000
    assert body["deadline_time"] == "23:59" and body["keep_when_closed"] is False
    assert body["possible_duplicate"]["slug"] == "existing"

    bad = client.post("/v1/ops/discover", headers=h, json={**form, "funding_type": "gift"})
    assert bad.status_code == 422
    assert "Unknown funding type: gift." in bad.json()["error"]["details"]["errors"]

    taxonomy = client.get("/v1/ops/discover/taxonomy", headers=h).json()
    assert {"key": "safe", "label": "SAFE", "funding_class": "dilutive"} in taxonomy["funding_types"]
    assert taxonomy["currencies"] == ["NGN", "USD", "EUR", "GBP"]
    assert taxonomy["funding_classes"]["debt"] == "Must be repaid"


# ---------------------------------------------------------------- seed


def test_the_reviewed_funding_listings_seed_cleanly(db) -> None:
    report = seed.run(db)
    assert report["invalid"] == 0
    rows = {o.title: o for o in db.scalars(select(StudentOpportunity)).all()}
    assert len(rows) == len(seed.load_manifest())

    hult = next(o for t, o in rows.items() if t.startswith("EF Hult Prize"))
    assert catalog.funding_for(hult)["class_label"] == "Takes equity"
    funded = [o for o in rows.values() if catalog.funding_for(o)]
    assert len(funded) >= 8

    # Re-running adds nothing, and --new-only leaves every existing row alone.
    assert seed.run(db)["created"] == 0
    only_new = seed.run(db, new_only=True)
    assert only_new["created"] == 0 and only_new["updated"] == 0


def test_the_seed_skips_an_entry_that_duplicates_an_existing_listing(db) -> None:
    _add(db, slug="tef-old", title="TEF Entrepreneurship Programme 2026",
         organization="Tony Elumelu Foundation")
    entry = {
        "title": "TEF Entrepreneurship Programme 2027",
        "organization": "Tony Elumelu Foundation",
        "application_url": "https://tef.example/apply",
        "source_url": "https://tef.example",
        "is_rolling": True,
    }
    report = seed.run(db, [entry])
    assert report["created"] == 0 and report["skipped"] == 1

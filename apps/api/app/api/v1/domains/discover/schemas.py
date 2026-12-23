"""Response contracts for Discover (verified student opportunities).

The student shapes (`DiscoverCardOut`, `DiscoverDetailOut`, ...) are a fixed contract
the mobile app is built against: add fields if needed, never rename or remove one.
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

DiscoverStatus = Literal["open", "closing_soon", "closed"]
FundingClass = Literal["non_dilutive", "dilutive", "debt"]


class DiscoverFundingOut(BaseModel):
    """The money a listing offers, ready to show. `amount_text` is formatted on the
    server ("Up to ₦50 million") so web and mobile read the same words."""

    type: str
    type_label: str
    funding_class: FundingClass
    # "No equity, no repayment" | "Takes equity" | "Must be repaid".
    class_label: str
    amount_text: str | None = None
    amount_min: int | None = None
    amount_max: int | None = None
    currency: str | None = None
    note: str | None = None
    equity_required: bool
    repayment_required: bool


class DiscoverCardOut(BaseModel):
    id: int
    slug: str
    title: str
    organization: str
    summary: str | None = None
    category: str
    location_scope: str
    location: str | None = None
    delivery_format: str | None = None
    deadline: date | None = None
    is_rolling: bool
    deadline_note: str | None = None
    # The organiser's closing time on the deadline day, "HH:MM" in WAT.
    deadline_time: str | None = None
    # Whole days to the deadline while it is open; null when closed or no deadline.
    days_left: int | None = None
    # Null when the listing offers no money.
    funding: DiscoverFundingOut | None = None
    status: DiscoverStatus
    verification_status: str
    is_partner: bool
    featured: bool
    saved: bool
    applied: bool


class DiscoverDetailOut(DiscoverCardOut):
    description: str | None = None
    eligibility: str | None = None
    benefits: str | None = None
    requirements: str | None = None
    application_steps: str | None = None
    eligible_summary: str | None = None
    application_url: str | None = None
    official_website: str | None = None
    source_url: str | None = None
    partner_note: str | None = None
    tags: list[str]
    levels: list[str]
    disciplines: list[str]
    verified_at: datetime | None = None
    last_checked_at: datetime | None = None


class DiscoverListOut(BaseModel):
    opportunities: list[DiscoverCardOut]
    categories: list[str]


class DiscoverMineOut(BaseModel):
    saved: list[DiscoverCardOut]
    applied: list[DiscoverCardOut]


class DiscoverSavedOut(BaseModel):
    saved: bool


class DiscoverAppliedOut(BaseModel):
    applied: bool


class DiscoverReportOut(BaseModel):
    id: int


# --- ops --------------------------------------------------------------------


class OpsDiscoverDuplicateOut(BaseModel):
    id: int
    slug: str
    title: str
    organization: str
    is_archived: bool


class OpsDiscoverOut(BaseModel):
    """Everything ops edits, plus the state and counts the console needs."""

    id: int
    slug: str
    title: str
    organization: str
    summary: str | None = None
    description: str | None = None
    eligibility: str | None = None
    benefits: str | None = None
    requirements: str | None = None
    application_steps: str | None = None
    eligible_summary: str | None = None
    category: str
    categories: list[str]
    disciplines: list[str]
    levels: list[str]
    tags: list[str]
    location_scope: str
    location: str | None = None
    delivery_format: str | None = None
    opens_at: date | None = None
    deadline: date | None = None
    is_rolling: bool
    deadline_note: str | None = None
    deadline_time: str | None = None
    keep_when_closed: bool = False
    funding_type: str | None = None
    funding_amount_min: int | None = None
    funding_amount_max: int | None = None
    funding_currency: str | None = None
    funding_note: str | None = None
    manually_closed: bool
    application_url: str | None = None
    official_website: str | None = None
    source_url: str | None = None
    is_partner: bool
    partner_note: str | None = None
    verification_status: str
    verified_at: datetime | None = None
    verified_by: int | None = None
    last_checked_at: datetime | None = None
    verification_notes: str | None = None
    is_published: bool
    featured: bool
    is_archived: bool
    published_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    # Computed: upcoming | open | closing_soon | closed.
    status: str
    needs_recheck: bool
    publish_problems: list[str]
    save_count: int = 0
    applied_count: int = 0
    open_report_count: int = 0
    # Set on a single listing (create, read, edit): another listing that looks like
    # the same programme. A warning for ops, never a block.
    possible_duplicate: OpsDiscoverDuplicateOut | None = None


class OpsDiscoverListOut(BaseModel):
    opportunities: list[OpsDiscoverOut]
    open_report_count: int


class OpsDiscoverActionOut(BaseModel):
    opportunity: OpsDiscoverOut
    message: str


class OpsDiscoverReportOut(BaseModel):
    id: int
    opportunity_id: int
    opportunity_slug: str
    opportunity_title: str
    user_id: int | None = None
    reason: str
    details: str | None = None
    resolved: bool
    resolved_at: datetime | None = None
    resolved_by: int | None = None
    resolution_note: str | None = None
    created_at: datetime | None = None


class OpsDiscoverReportListOut(BaseModel):
    reports: list[OpsDiscoverReportOut]


class OpsFundingTypeOut(BaseModel):
    key: str
    label: str
    funding_class: FundingClass


class OpsDiscoverTaxonomyOut(BaseModel):
    """The allowed keys, so the admin form never hard-codes a list that drifts."""

    categories: list[str]
    disciplines: list[str]
    levels: list[str]
    location_scopes: list[str]
    delivery_formats: list[str]
    report_reasons: list[str]
    actions: list[str]
    funding_types: list[OpsFundingTypeOut]
    funding_classes: dict[str, str]
    currencies: list[str]

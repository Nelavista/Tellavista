"""Funding on student opportunities: what students are told about the money (amount, equity,
repayment), closing times, closed records, the funding filter, duplicate detection, and the
reviewed manifest itself."""
from datetime import datetime, timedelta

import pytest

from app.extensions import db
from app.models import StudentOpportunity
from app.services import student_opportunity_service as svc
from test_student_opportunities import TODAY, _add, _opp


@pytest.mark.parametrize('fields,amount', [
    (dict(funding_amount_max=50_000_000, funding_currency='NGN'), 'Up to ₦50 million'),
    (dict(funding_amount_min=5_000, funding_amount_max=10_000, funding_currency='USD'), 'US$5,000 to US$10,000'),
    (dict(funding_amount_min=5_000, funding_amount_max=5_000, funding_currency='USD'), 'US$5,000'),
    (dict(funding_amount_max=2_500_000, funding_currency='USD'), 'Up to US$2.5 million'),
    (dict(funding_amount_max=1_234_567, funding_currency='NGN'), 'Up to ₦1,234,567'),
    (dict(), None),
])
def test_amount_wording(fields, amount):
    assert svc.funding_for(_opp(funding_type='grant', **fields))['amount'] == amount


@pytest.mark.parametrize('ftype,equity,repay', [
    ('government_grant', False, False), ('cash_prize', False, False), ('safe', True, False), ('loan', False, True),
])
def test_type_decides_equity_and_repayment(ftype, equity, repay):
    money = svc.funding_for(_opp(funding_type=ftype))
    assert (money['equity_required'], money['repayment_required']) == (equity, repay)


def test_no_funding_type_shows_nothing():
    assert svc.funding_for(_opp()) is None


def test_closes_at_the_organisers_time_on_the_last_day(monkeypatch):
    o = _opp(deadline=TODAY, deadline_time='18:00')
    monkeypatch.setattr(svc, 'now_wat', lambda: datetime(2026, 11, 16, 17, 59))
    assert svc.compute_status(o)['label'] == 'Closing today'
    monkeypatch.setattr(svc, 'now_wat', lambda: datetime(2026, 11, 16, 18, 1))
    assert svc.compute_status(o)['key'] == 'closed'
    assert svc.format_deadline(o) == 'November 16, 2026, 6:00 pm WAT'


def test_closed_record_needs_the_explicit_flag():
    past = TODAY - timedelta(days=40)
    assert svc.publish_problems(_opp(deadline=past), today=TODAY)
    kept = _opp(deadline=past, keep_when_closed=True)
    assert svc.publish_problems(kept, today=TODAY) == []
    assert not svc.is_active(kept, TODAY)
    # The flag never lets an unverified listing through.
    assert svc.publish_problems(_opp(deadline=past, keep_when_closed=True, verification_status='unverified'), today=TODAY)


def test_funding_filter():
    grant, stake, loan, none = (_opp(funding_type=t) for t in ('grant', 'equity_investment', 'loan', None))
    every = [grant, stake, loan, none]
    assert svc.apply_filters(every, funding='any', today=TODAY) == [grant, stake, loan]
    assert svc.apply_filters(every, funding='non_dilutive', today=TODAY) == [grant]
    assert svc.apply_filters(every, funding='dilutive', today=TODAY) == [stake]
    assert svc.apply_filters(every, funding='debt', today=TODAY) == [loan]


def test_form_rejects_incomplete_or_bad_money(app):
    with app.app_context():
        form = {'title': 'T', 'organization': 'O', 'funding_amount_max': '50,000,000'}
        errors = ' '.join(svc.apply_form(_opp(), form))
        assert 'funding type' in errors and 'currency' in errors
        form.update(funding_type='grant', funding_currency='NGN')
        o = _opp()
        assert svc.apply_form(o, form) == []
        assert o.funding_amount_max == 50_000_000
        assert svc.apply_form(_opp(), {**form, 'funding_amount_max': 'lots'})
        assert svc.apply_form(_opp(), {**form, 'deadline_time': '25:00'})


def test_pages_show_money_and_keep_closed_out_of_open(app, client, make_user, login_as):
    today = svc.today_wat()
    _add(app, slug='big-grant', title='Big Grant', deadline=today + timedelta(days=14), funding_type='grant',
         funding_amount_max=50_000_000, funding_currency='NGN')
    _add(app, slug='stake', title='Stake Prize', deadline=today + timedelta(days=40), funding_type='equity_investment')
    _add(app, slug='old', title='Old Venture Grant', deadline=today - timedelta(days=60), keep_when_closed=True,
         funding_type='government_grant', featured=True)
    login_as(client, make_user(username='ada', email='ada@example.com'))

    home = client.get('/opportunities/discover').get_data(as_text=True)
    assert 'Up to ₦50 million' in home and 'No equity, no repayment' in home
    assert '14 days left' in home
    assert 'Takes equity' in home and 'Amount not published' in home
    assert 'Old Venture Grant' not in home

    only = client.get('/opportunities/discover?funding=non_dilutive').get_data(as_text=True)
    assert 'Big Grant' in only and 'Stake Prize' not in only

    # Searching for a closed programme finds it, under its real status.
    found = client.get('/opportunities/discover?q=old+venture').get_data(as_text=True)
    assert '0 open results' in found and 'Not open right now' in found and 'Old Venture Grant' in found
    assert 'Old Venture Grant' in client.get('/opportunities/discover/archive').get_data(as_text=True)
    detail = client.get('/opportunities/discover/old').get_data(as_text=True)
    assert 'Applications closed' in detail and 'Apply now' not in detail


def test_seed_is_repeatable_and_skips_lookalikes(app):
    from scripts.seed.seed_student_opportunities import load_manifest, run, DEFAULT_MANIFEST
    entries = load_manifest(DEFAULT_MANIFEST)
    with app.app_context():
        first = run(entries, apply=True)
        assert first['invalid'] == 0 and first['created'] == len(entries)
        assert run(entries, apply=True)['created'] == 0
        assert run(entries, apply=True, new_only=True)['skipped'] == len(entries)
        # Same programme under a slightly different name.
        again = dict(next(e for e in entries if 'Imagine Cup' in e['title']), title='The Microsoft Imagine Cup 2028',
                     organization='Microsoft Corp', application_url='https://example.org/other')
        assert run([again], apply=True) == {'created': 0, 'updated': 0, 'skipped': 1, 'invalid': 0, 'published': 0, 'drafts': 0}
        assert StudentOpportunity.query.count() == len(entries)
        svcg = StudentOpportunity.query.filter(StudentOpportunity.title.contains('S-VCG')).one()
        assert svcg.is_published and svc.compute_status(svcg)['key'] == 'closed'


def test_manifest_money_is_complete():
    from scripts.seed.seed_student_opportunities import load_manifest, DEFAULT_MANIFEST
    for e in load_manifest(DEFAULT_MANIFEST):
        if e.get('funding_type'):
            assert e['funding_type'] in svc.FUNDING_TYPE_KEYS
            assert e.get('funding_amount_max') is None or e['funding_currency'] in svc.CURRENCY_KEYS
        if e.get('publish'):
            assert e['source_url'].startswith('https://') and e['application_url'].startswith('https://') and e['verified_on']

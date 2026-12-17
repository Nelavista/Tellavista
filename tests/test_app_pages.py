"""Pages the Nelavista mobile app links to on nelavista.com.

The app ships while nelavista.com is still V1, and it opens these addresses for
its privacy notice, terms, contributor terms, FAQ and support. Apple and Google
check the privacy link, so a 404 here can get the app rejected. The legal pages
carry the V2 texts and version the app asks students to accept.
"""
import pytest

APP_PAGES = {
    '/legal/privacy': 'Privacy notice',
    '/legal/terms': 'Terms of service',
    '/legal/contributor-terms': 'Contributor terms',
    '/faq': 'The short answers',
    '/contact': 'Tell us what is not working',
}


@pytest.fixture
def pages_client(app):
    from app.routes.static_pages_routes import pages_bp
    app.register_blueprint(pages_bp)
    return app.test_client()


@pytest.mark.parametrize('path,heading', APP_PAGES.items())
def test_every_page_the_app_opens_exists(pages_client, path, heading):
    resp = pages_client.get(path)
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert heading in html
    assert 'support@nelavista.com' in html or path == '/faq'
    # Every page links to the others, so a reader can find the rest from any one.
    for other in APP_PAGES:
        assert f'href="{other}"' in html


@pytest.mark.parametrize('path', ['/legal/privacy', '/legal/terms', '/legal/contributor-terms'])
def test_legal_pages_show_the_version_the_app_records(pages_client, path):
    html = pages_client.get(path).get_data(as_text=True)
    assert 'Version 2026-10-01' in html


def test_privacy_notice_covers_what_the_stores_ask_about(pages_client):
    html = pages_client.get('/legal/privacy').get_data(as_text=True)
    for section in ('What we collect', 'How long we keep it', 'delete your account', 'push-device registrations'):
        assert section in html


def test_v1_policy_pages_are_unchanged(pages_client):
    assert pages_client.get('/privacy-policy').status_code == 200
    assert pages_client.get('/terms-of-service').status_code == 200

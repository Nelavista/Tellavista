"""The landing page and footer say the mobile app is coming to both stores.

The app is not listed yet, so the notice must not link to a store page: a dead
or guessed store URL would send students nowhere.
"""
import pytest


@pytest.fixture
def pages_client(app):
    from app.routes.static_pages_routes import pages_bp
    app.register_blueprint(pages_bp)
    return app.test_client()


def test_landing_announces_the_app_for_both_stores(pages_client):
    resp = pages_client.get('/')
    assert resp.status_code == 200
    html = resp.get_data(as_text=True)
    assert 'id="mobile-app"' in html
    assert 'Nelavista is coming to your phone.' in html
    assert 'Coming soon on the</small>App Store' in html
    assert 'Coming soon on</small>Google Play' in html


def test_footer_lists_both_stores_as_coming_soon(pages_client):
    html = pages_client.get('/').get_data(as_text=True)
    assert '<h4>Get the app</h4>' in html
    assert 'App Store <span>coming soon</span>' in html
    assert 'Google Play <span>coming soon</span>' in html


def test_no_store_links_before_the_listings_are_live(pages_client):
    html = pages_client.get('/').get_data(as_text=True)
    assert 'apps.apple.com' not in html
    assert 'play.google.com' not in html

from flask import Blueprint, render_template

from app.routes.dashboard_routes import _landing_stats

pages_bp = Blueprint('pages', __name__)


@pages_bp.route('/about')
def about():
    return render_template('about.html')


@pages_bp.route('/impact')
def impact():
    # Same live skill/university counts as the landing page, so the two pages can't disagree.
    # The student and AI-training figures are fixed, verified numbers set in impact.html.
    return render_template('impact.html', stats=_landing_stats())


@pages_bp.route('/privacy-policy')
def privacy_policy():
    return render_template('privacy-policy.html')


@pages_bp.route('/terms-of-service')
def terms_of_service():
    return render_template('terms-of-service.html')


# Pages the Nelavista mobile app opens on nelavista.com while this site is still V1.
# The legal texts are the V2 documents the app asks students to accept, so they
# carry the V2 document version (DEFAULT_TERMS_VERSION in apps/api on develop).
# V1's own /privacy-policy and /terms-of-service above are unchanged.
APP_DOCUMENT_VERSION = '2026-10-01'


@pages_bp.route('/legal/privacy')
def app_privacy():
    return render_template('app_pages/privacy.html', current='privacy', version=APP_DOCUMENT_VERSION)


@pages_bp.route('/legal/terms')
def app_terms():
    return render_template('app_pages/terms.html', current='terms', version=APP_DOCUMENT_VERSION)


@pages_bp.route('/legal/contributor-terms')
def app_contributor_terms():
    return render_template(
        'app_pages/contributor_terms.html', current='contributor-terms', version=APP_DOCUMENT_VERSION
    )


@pages_bp.route('/faq')
def app_faq():
    return render_template('app_pages/faq.html', current='faq')


@pages_bp.route('/contact')
def app_contact():
    return render_template('app_pages/contact.html', current='contact')


@pages_bp.route("/mat101")
def math101():
    return render_template("mat101.html")

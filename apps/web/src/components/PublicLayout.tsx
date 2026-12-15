import { BrandMark, ThemeToggle } from '@nelavista/ui';
import { MotionConfig } from 'motion/react';
import * as React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

import { usePageMeta } from '../lib/page-meta';
import { useSession } from '../lib/session';
import { useTheme } from '../lib/theme-context';
import { BrandFilm } from './BrandFilm';
import { MobileAppSoonFooter } from './MobileAppSoon';
import { NewsletterSignup } from './NewsletterSignup';
import { PageTransition } from './Reveal';
import { SocialLinks } from './SocialLinks';

const NAV = [
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/impact', label: 'Impact' },
  { to: '/hire', label: 'Hire talent' },
  { to: '/faq', label: 'FAQ' },
];

function useScrolled(threshold: number): boolean {
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const update = () => {
      const next = window.scrollY > threshold;
      setScrolled((current) => (current === next ? current : next));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [threshold]);

  return scrolled;
}

export function PublicLayout({ children }: { children: React.ReactNode }): JSX.Element {
  usePageMeta();
  const location = useLocation();
  const { status } = useSession();
  const { theme, toggle } = useTheme();
  const signedIn = status === 'authenticated';
  const mainRef = React.useRef<HTMLElement | null>(null);
  const firstRoute = React.useRef(true);
  const scrolled = useScrolled(24);

  React.useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    mainRef.current?.focus();
  }, [location.pathname]);

  return (
    <div className="nv-public">
      <a className="nv-skip-link" href="#main">
        Skip to content
      </a>
      <header className="nv-public__header" data-scrolled={scrolled}>
        <div className="nv-public__header-inner">
          <Link className="nv-public__brand" to="/" aria-label="Nelavista home">
            <BrandMark />
          </Link>

          <nav className="nv-public__nav" aria-label="Public">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="nv-public__actions">
            <ThemeToggle theme={theme} onToggle={toggle} />
            {signedIn ? (
              <Link className="nv-button nv-button--sm" to="/home">
                Open app
              </Link>
            ) : (
              <>
                <Link className="nv-button nv-button--ghost nv-button--sm" to="/login">
                  Sign in
                </Link>
                <Link className="nv-button nv-button--sm" to="/signup">
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>

        <nav className="nv-public__mobile-nav" aria-label="Public mobile">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1}>
        <MotionConfig reducedMotion="user">
          <PageTransition key={location.pathname}>{children}</PageTransition>
        </MotionConfig>
      </main>

      <BrandFilm />

      <footer className="nv-public__footer">
        <div className="nv-public__footer-inner">
          <div className="nv-footer-grid">
            <div className="nv-footer-col">
              <p style={{ maxWidth: '34ch' }}>
                A working record for Nigerian university students: learn it, prove it, get paid for it.
              </p>
              <NewsletterSignup />
              <SocialLinks />
            </div>
            <div className="nv-footer-col">
              <h2>Product</h2>
              <Link to="/features">Features</Link>
              <Link to="/how-it-works">How it works</Link>
              <Link to="/pricing">Pricing</Link>
              <Link to="/about">About</Link>
              <Link to="/impact">Impact</Link>
            </div>
            <div className="nv-footer-col">
              <h2>Students</h2>
              <Link to="/signup">Create account</Link>
              <Link to="/login">Sign in</Link>
              <Link to="/faq">FAQ</Link>
            </div>
            <div className="nv-footer-col">
              <h2>Employers</h2>
              <Link to="/hire">Hire talent</Link>
              <Link to="/hire/request">Request talent</Link>
              <Link to="/pricing">Pricing</Link>
            </div>
            <div className="nv-footer-col">
              <h2>Legal</h2>
              <Link to="/legal/privacy">Privacy</Link>
              <Link to="/legal/terms">Terms</Link>
              <Link to="/legal/contributor-terms">Contributor terms</Link>
              <Link to="/contact">Contact</Link>
            </div>
            <MobileAppSoonFooter />
          </div>
          <div className="nv-footer-base">
            <span>Nelavista &copy; 2025 - {new Date().getFullYear()} All rights reserved.</span>
            <span>Built for African university students. Nigeria first.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

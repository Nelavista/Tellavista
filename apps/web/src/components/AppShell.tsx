import { Avatar, BrandMark, ConfirmDialog, ThemeToggle } from '@nelavista/ui';
import {
  BadgeCheck,
  Bell,
  BookOpen,
  Briefcase,
  ClipboardCheck,
  Compass,
  FileText,
  GraduationCap,
  HandCoins,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useSession } from '../lib/session';
import { useTheme } from '../lib/theme-context';
import { AnnouncementBanner } from './AnnouncementBanner';
import { ConsentGate } from './ConsentGate';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Extra routes that belong to this item but are not rendered as its own link. */
  activeFor?: string[];
}

const GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Overview',
    items: [{ to: '/home', label: 'Home', icon: LayoutDashboard }],
  },
  {
    label: 'Learn',
    items: [
      { to: '/academia', label: 'Academia', icon: GraduationCap },
      { to: '/academia/materials', label: 'Materials', icon: BookOpen },
      { to: '/academia/ask', label: 'Ask Nelavista', icon: Sparkles },
      { to: '/academia/cbt', label: 'CBT practice', icon: ClipboardCheck },
      { to: '/campus', label: 'Campus', icon: MapPin },
    ],
  },
  {
    label: 'Prove',
    items: [
      { to: '/skills', label: 'Skills', icon: Sparkles },
      { to: '/skills/my-learning', label: 'My learning', icon: BookOpen },
      { to: '/verification', label: 'Verification', icon: BadgeCheck },
      { to: '/transcript', label: 'Transcript', icon: FileText },
      { to: '/talent', label: 'Talent profile', icon: FileText },
    ],
  },
  {
    label: 'Work',
    items: [
      // Discover leads the Opportunities space: verified third-party programmes
      // every student can act on today, before managed work that needs proof.
      { to: '/opportunities/discover', label: 'Discover', icon: Compass },
      { to: '/opportunities', label: 'Opportunities', icon: Briefcase },
      { to: '/opportunities/matches', label: 'Matches', icon: Target },
      // Gigs sit after the opportunities entries (and after Discover once it lands).
      { to: '/opportunities/gigs', label: 'Gigs', icon: HandCoins },
      { to: '/eligibility', label: 'Eligibility', icon: ShieldCheck },
      { to: '/work', label: 'My work', icon: ClipboardCheck },
      { to: '/earnings', label: 'Earnings', icon: Wallet },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const MOBILE: NavItem[] = [
  { to: '/home', label: 'Home', icon: LayoutDashboard },
  { to: '/academia', label: 'Academia', icon: GraduationCap },
  { to: '/skills', label: 'Skills', icon: Sparkles },
  { activeFor: ['/work'], to: '/opportunities', label: 'Work', icon: Briefcase },
  { to: '/earnings', label: 'Earnings', icon: Wallet },
];

const SIDEBAR_ITEMS = GROUPS.flatMap((group) => group.items);

function activeDestination(pathname: string, items: NavItem[]): string | null {
  let destination: string | null = null;
  let longest = -1;
  for (const item of items) {
    for (const prefix of [item.to, ...(item.activeFor ?? [])]) {
      if (pathname !== prefix && !pathname.startsWith(`${prefix}/`)) continue;
      if (prefix.length > longest) {
        destination = item.to;
        longest = prefix.length;
      }
    }
  }
  return destination;
}

const TITLES: Array<[string, string]> = [
  ['/home', 'Overview'],
  ['/academia/materials', 'Materials'],
  ['/academia/ask', 'Ask Nelavista'],
  ['/academia/cbt/history', 'CBT history'],
  ['/academia/cbt', 'CBT practice'],
  ['/academia/courses', 'Course'],
  ['/academia/topics', 'Topic'],
  ['/academia', 'Academia'],
  ['/campus', 'Campus'],
  ['/skills/my-learning', 'My learning'],
  ['/skills/paths', 'Skill path'],
  ['/skills/lessons', 'Lesson'],
  ['/skills/practice', 'Practice'],
  ['/skills', 'Skills'],
  ['/verification/assessments', 'Assessment'],
  ['/verification/attempts', 'Attempt review'],
  ['/verification/practical', 'Practical task'],
  ['/verification', 'Verification'],
  ['/transcript', 'Transcript'],
  ['/opportunities/discover/mine', 'Saved & applied'],
  ['/opportunities/discover/archive', 'Closed opportunities'],
  ['/opportunities/discover', 'Discover'],
  ['/opportunities/applications', 'My applications'],
  ['/opportunities/matches', 'Matches'],
  ['/opportunities/gigs', 'Gigs'],
  ['/eligibility', 'Eligibility'],
  ['/opportunities', 'Opportunities'],
  ['/work', 'My work'],
  ['/earnings', 'Earnings'],
  ['/notifications', 'Notifications'],
  ['/settings/security', 'Security'],
  ['/settings/notifications', 'Notifications'],
  ['/settings/data', 'Your data'],
  ['/settings', 'Settings'],
  ['/talent', 'Talent profile'],
  ['/onboarding', 'Set up your account'],
];

function titleFor(pathname: string): string {
  const match = TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return match?.[1] ?? 'Nelavista';
}

export function PageTransition({ children }: { children: React.ReactNode }): JSX.Element {
  const location = useLocation();
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

export function AppShell({ children }: { children: React.ReactNode }): JSX.Element {
  const { me, profile, logout } = useSession();
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = React.useState(false);
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const mainRef = React.useRef<HTMLElement | null>(null);
  const firstRoute = React.useRef(true);

  const name = profile?.display_name ?? me?.name ?? me?.username ?? 'Student';
  const role = me?.role === 'super_admin' ? 'Admin' : me?.role === 'employer' ? 'Employer' : 'Student';
  const activeSidebarTo = activeDestination(location.pathname, SIDEBAR_ITEMS);
  const activeMobileTo = activeDestination(location.pathname, MOBILE);

  React.useEffect(() => {
    document.title = `${titleFor(location.pathname)} | Nelavista`;
    window.scrollTo(0, 0);
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    mainRef.current?.focus();
  }, [location.pathname]);

  async function onSignOut(): Promise<void> {
    setBusy(true);
    try {
      await logout();
      setConfirmSignOut(false);
      navigate('/', { replace: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nv-shell">
      <a className="nv-skip-link" href="#main">
        Skip to content
      </a>

      <aside className="nv-sidebar" aria-label="Primary">
        <Link className="nv-sidebar__brand" to="/home" aria-label="Nelavista home">
          <BrandMark />
        </Link>

        <nav className="nv-sidebar__nav">
          {GROUPS.map((group) => (
            <React.Fragment key={group.label}>
              <p className="nv-sidebar__group">{group.label}</p>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    aria-current={activeSidebarTo === item.to ? 'page' : undefined}
                    className="nv-sidebar__link"
                    key={item.to}
                    to={item.to}
                  >
                    <Icon aria-hidden="true" size={16} strokeWidth={1.7} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </React.Fragment>
          ))}
        </nav>

        <div className="nv-sidebar__footer">
          <div className="nv-row" style={{ marginBottom: 'var(--nv-space-md)' }}>
            <Avatar name={name} />
            <div style={{ minWidth: 0 }}>
              <p
                className="nv-h4"
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {name}
              </p>
              <p className="nv-meta">{role}</p>
            </div>
          </div>
          <button
            className="nv-button nv-button--ghost nv-button--block nv-button--sm"
            type="button"
            disabled={busy}
            onClick={() => setConfirmSignOut(true)}
          >
            <LogOut aria-hidden="true" size={15} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="nv-shell__main">
        <div className="nv-mobile-bar">
          <Link className="nv-sidebar__brand" to="/home" aria-label="Nelavista home">
            <BrandMark />
          </Link>
          <div className="nv-row" style={{ gap: 'var(--nv-space-xs)' }}>
            <Link className="nv-icon-button" to="/notifications" aria-label="Notifications">
              <Bell aria-hidden="true" size={17} />
            </Link>
            <Link className="nv-avatar" to="/settings" aria-label="Account settings">
              {name.slice(0, 1).toUpperCase()}
            </Link>
          </div>
        </div>

        <header className="nv-topbar">
          <div className="nv-topbar__left">
            <span className="nv-meta">Student workspace</span>
            <span aria-hidden="true" className="nv-subtle">
              /
            </span>
            <span className="nv-topbar__title">{titleFor(location.pathname)}</span>
          </div>
          <div className="nv-topbar__actions">
            <ThemeToggle theme={theme} onToggle={toggle} />
            <Link className="nv-icon-button" to="/notifications" aria-label="Notifications">
              <Bell aria-hidden="true" size={17} />
            </Link>
            <Link className="nv-icon-button" to="/settings" aria-label="Account settings">
              <Avatar name={name} />
            </Link>
          </div>
        </header>

        <nav className="nv-mobile-nav" aria-label="Student mobile">
          {MOBILE.map((item) => {
            const Icon = item.icon;
            return (
              <Link aria-current={activeMobileTo === item.to ? 'page' : undefined} key={item.to} to={item.to}>
                <Icon aria-hidden="true" size={14} strokeWidth={1.7} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <main className="nv-content" id="main" ref={mainRef} tabIndex={-1}>
          <div className="nv-content__inner">
            <ConsentGate />
            <AnnouncementBanner />
            <PageTransition>{children}</PageTransition>
          </div>
        </main>
      </div>

      <ConfirmDialog
        body={
          <p>
            You will need your password, and your authenticator code if 2FA is on, to open this workspace
            again. Nothing in your record changes.
          </p>
        }
        busy={busy}
        busyLabel="Signing out"
        confirmLabel="Sign out"
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => void onSignOut()}
        open={confirmSignOut}
        title="Are you sure you want to sign out?"
      />
    </div>
  );
}

/**
 * Mobile 1.0 shell rules: navigation, links from the web and email, the
 * re-consent rule, form checks and the four spaces. Pure modules only, so the
 * rules hold without a device.
 */
import { describe, expect, it } from 'vitest';

import { outdatedConsents } from './consent';
import { parseAuthLink, parseDeepLink, routeFromNotification } from './deepLink';
import { dateOfBirthProblem, newPasswordProblem, signupProblem } from './forms';
import { pathNeedsStudies, pathRoute } from './paths';
import { reduce, tabOf } from './router';

describe('navigation', () => {
  it('pushes, pops and never duplicates the screen on top', () => {
    let stack = reduce([{ name: 'home' }], { type: 'push', route: { name: 'notifications' } });
    expect(stack).toEqual([{ name: 'home' }, { name: 'notifications' }]);
    stack = reduce(stack, { type: 'push', route: { name: 'notifications' } });
    expect(stack).toHaveLength(2);
    expect(reduce(stack, { type: 'back' })).toEqual([{ name: 'home' }]);
  });

  it('resets to a tab root, with Home underneath so back returns home', () => {
    const deep = [{ name: 'home' } as const, { name: 'skills' } as const, { name: 'skill', slug: 'x' } as const];
    expect(reduce(deep, { type: 'tab', tab: 'work' })).toEqual([{ name: 'home' }, { name: 'opportunities' }]);
    expect(reduce(deep, { type: 'tab', tab: 'home' })).toEqual([{ name: 'home' }]);
  });

  it('treats navigating to a tab root as tapping the tab', () => {
    const deep = [{ name: 'home' } as const, { name: 'opportunities' } as const, { name: 'gigs' } as const];
    expect(reduce(deep, { type: 'push', route: { name: 'academia' } })).toEqual([
      { name: 'home' },
      { name: 'academia' },
    ]);
  });

  it('lets the OS close the app only from Home root', () => {
    const home = [{ name: 'home' } as const];
    expect(reduce(home, { type: 'back' })).toBe(home);
    expect(reduce([{ name: 'settings' }], { type: 'back' })).toEqual([{ name: 'home' }]);
  });

  it('highlights the tab a screen belongs to', () => {
    expect(tabOf({ name: 'gig', slug: 'a' })).toBe('work');
    expect(tabOf({ name: 'discover-detail', slug: 'a' })).toBe('work');
    expect(tabOf({ name: 'campus-map' })).toBe('academia');
    expect(tabOf({ name: 'attempt-review', id: 3 })).toBe('skills');
    expect(tabOf({ name: 'change-password' })).toBe('me');
  });
});

describe('deep links (web paths)', () => {
  it('opens the new Opportunities space screens', () => {
    expect(parseDeepLink('https://nelavista.com/opportunities/discover')).toEqual({ name: 'discover' });
    expect(parseDeepLink('https://nelavista.com/opportunities/discover?category=entrepreneurship')).toEqual({
      name: 'discover',
      category: 'entrepreneurship',
    });
    expect(parseDeepLink('https://nelavista.com/opportunities/discover/tef-programme')).toEqual({
      name: 'discover-detail',
      slug: 'tef-programme',
    });
    expect(parseDeepLink('nelavista://opportunities/gigs/mine')).toEqual({ name: 'gigs-mine' });
    expect(parseDeepLink('https://nelavista.com/opportunities/gigs/logo-design')).toEqual({
      name: 'gig',
      slug: 'logo-design',
    });
    expect(parseDeepLink('https://nelavista.com/opportunities/matches')).toEqual({ name: 'matches' });
    expect(parseDeepLink('https://nelavista.com/opportunities/applications')).toEqual({ name: 'applications' });
    // A managed opportunity slug still opens its detail.
    expect(parseDeepLink('https://nelavista.com/opportunities/data-labelling')).toEqual({
      name: 'opportunity',
      slug: 'data-labelling',
    });
  });

  it('opens the Discover archive as a tab, not as an opportunity slug', () => {
    expect(parseDeepLink('https://nelavista.com/opportunities/discover/archive')).toEqual({
      name: 'discover-mine',
      tab: 'archive',
    });
    expect(parseDeepLink('https://nelavista.com/opportunities/discover/mine')).toEqual({ name: 'discover-mine' });
  });

  it('opens Academia, Skills and Work detail screens', () => {
    expect(parseDeepLink('https://nelavista.com/academia/courses/CSC101')).toEqual({ name: 'course', code: 'CSC101' });
    expect(parseDeepLink('https://nelavista.com/academia/topics/12')).toEqual({ name: 'topic', id: 12 });
    expect(parseDeepLink('https://nelavista.com/academia/cbt/history')).toEqual({ name: 'cbt-history' });
    expect(parseDeepLink('https://nelavista.com/verification/attempts/5')).toEqual({ name: 'attempt-review', id: 5 });
    expect(parseDeepLink('https://nelavista.com/verification/practical/brief-1')).toEqual({
      name: 'practical-task',
      slug: 'brief-1',
    });
    expect(parseDeepLink('https://nelavista.com/skills/my-learning')).toEqual({ name: 'my-learning' });
    expect(parseDeepLink('https://nelavista.com/skills/practice/4')).toEqual({ name: 'practice', id: 4 });
    expect(parseDeepLink('https://nelavista.com/work/assignments/9/messages')).toEqual({
      name: 'messages',
      assignmentId: 9,
    });
    expect(parseDeepLink('https://nelavista.com/campus/map/3')).toEqual({ name: 'campus-map', universityId: 3 });
    expect(parseDeepLink('https://nelavista.com/settings/security')).toEqual({ name: 'change-password' });
  });

  it('refuses malformed ids instead of opening a broken screen', () => {
    expect(parseDeepLink('https://nelavista.com/academia/topics/abc')).toBeNull();
    expect(parseDeepLink('https://nelavista.com/work/assignments/0')).toBeNull();
    expect(parseDeepLink('https://nelavista.com/academia/unknown')).toBeNull();
    expect(parseDeepLink('http://nelavista.com/skills')).toBeNull();
  });

  it('reads email links that must work signed out', () => {
    expect(parseAuthLink('https://nelavista.com/auth/verify?token=abc')).toEqual({ kind: 'verify-email', token: 'abc' });
    expect(parseAuthLink('nelavista://auth/reset?token=xyz')).toEqual({ kind: 'reset-password', token: 'xyz' });
    expect(parseAuthLink('https://nelavista.com/auth/reset')).toBeNull();
    expect(parseAuthLink('https://evil.example/auth/reset?token=x')).toBeNull();
  });

  it('routes a tapped notification by url or path', () => {
    expect(routeFromNotification({ path: '/work/assignments/3' })).toEqual({ name: 'assignment', id: 3 });
    expect(routeFromNotification({ url: 'https://nelavista.com/earnings' })).toEqual({ name: 'earnings' });
    expect(routeFromNotification({})).toBeNull();
  });
});

describe('re-consent', () => {
  const row = (kind: string, version: string, created: string, granted = true) => ({
    kind,
    document_version: version,
    granted,
    created_at: created,
  });

  it('asks for every document whose latest acceptance is an older version', () => {
    const rows = [row('terms_of_service', '2026-10-01', '2026-10-02'), row('privacy_policy', '2026-12-01', '2026-12-02')];
    expect(outdatedConsents(rows, '2026-12-01').map((doc) => doc.kind)).toEqual(['terms_of_service']);
  });

  it('does not count a withdrawal, and is satisfied by current acceptances', () => {
    const rows = [
      row('terms_of_service', '2026-12-01', '2026-12-02'),
      row('privacy_policy', '2026-12-01', '2026-12-02', false),
    ];
    expect(outdatedConsents(rows, '2026-12-01').map((doc) => doc.kind)).toEqual(['privacy_policy']);
    rows.push(row('privacy_policy', '2026-12-01', '2026-12-03'));
    expect(outdatedConsents(rows, '2026-12-01')).toEqual([]);
  });
});

describe('form checks', () => {
  it('mirrors the web signup rules', () => {
    const ok = { email: 'a@b.ng', username: 'ada.o', password: 'long-enough-1', accepted: true };
    expect(signupProblem(ok)).toBeNull();
    expect(signupProblem({ ...ok, username: 'a b' })).toMatch(/Usernames/);
    expect(signupProblem({ ...ok, password: 'short' })).toMatch(/10 characters/);
    expect(signupProblem({ ...ok, accepted: false })).toMatch(/accept/);
  });

  it('checks a new password and its repeat', () => {
    expect(newPasswordProblem('long-enough-1', 'long-enough-1')).toBeNull();
    expect(newPasswordProblem('long-enough-1', 'long-enough-2')).toMatch(/match/);
  });

  it('accepts only real past dates of birth', () => {
    const today = new Date(Date.UTC(2026, 11, 15));
    expect(dateOfBirthProblem('2004-05-17', today)).toBeNull();
    expect(dateOfBirthProblem('2004-02-30', today)).toMatch(/does not exist/);
    expect(dateOfBirthProblem('17/05/2004', today)).toMatch(/format/);
    expect(dateOfBirthProblem('2030-01-01', today)).toMatch(/future/);
  });
});

describe('spaces', () => {
  it('asks for studies only where the space reads them', () => {
    expect(pathNeedsStudies('academia')).toBe(true);
    expect(pathNeedsStudies('campus')).toBe(true);
    expect(pathNeedsStudies('skills')).toBe(false);
    expect(pathRoute('opportunities')).toEqual({ name: 'opportunities' });
  });
});

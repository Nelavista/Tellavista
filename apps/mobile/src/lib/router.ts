/**
 * The navigation model: one stack per session, five tab roots.
 *
 * Kept pure (no React, no native modules) so the rules are unit-tested:
 * tapping a tab resets the stack to that tab's root, Android back pops one
 * screen, and back on a tab root returns to Home before the app is allowed to
 * close. A deep link pushes onto whatever the student is doing.
 */
import type { Route } from './deepLink';

export type Tab = 'home' | 'academia' | 'skills' | 'work' | 'me';

export const TABS: ReadonlyArray<{ tab: Tab; label: string; root: Route }> = [
  { tab: 'home', label: 'Home', root: { name: 'home' } },
  { tab: 'academia', label: 'Academia', root: { name: 'academia' } },
  { tab: 'skills', label: 'Skills', root: { name: 'skills' } },
  { tab: 'work', label: 'Work', root: { name: 'opportunities' } },
  { tab: 'me', label: 'Me', root: { name: 'me' } },
];

const TAB_OF: Partial<Record<Route['name'], Tab>> = {
  home: 'home',
  notifications: 'home',

  academia: 'academia',
  materials: 'academia',
  material: 'academia',
  ask: 'academia',
  cbt: 'academia',
  'cbt-history': 'academia',
  'cbt-adaptive': 'academia',
  course: 'academia',
  topic: 'academia',
  campus: 'academia',
  'campus-map': 'academia',

  skills: 'skills',
  'my-learning': 'skills',
  lab: 'skills',
  languages: 'skills',
  skill: 'skills',
  path: 'skills',
  lesson: 'skills',
  practice: 'skills',
  verification: 'skills',
  assessment: 'skills',
  'attempt-review': 'skills',
  practical: 'skills',
  'practical-task': 'skills',
  transcript: 'skills',

  opportunities: 'work',
  opportunity: 'work',
  matches: 'work',
  eligibility: 'work',
  applications: 'work',
  discover: 'work',
  'discover-detail': 'work',
  'discover-mine': 'work',
  gigs: 'work',
  gig: 'work',
  'gigs-mine': 'work',
  work: 'work',
  assignment: 'work',
  messages: 'work',
  submissions: 'work',
  quality: 'work',
  earnings: 'work',

  me: 'me',
  settings: 'me',
  talent: 'me',
  consents: 'me',
  'push-devices': 'me',
  'change-password': 'me',
  profile: 'me',
  onboarding: 'me',
};

export function tabOf(route: Route): Tab {
  return TAB_OF[route.name] ?? 'home';
}

export function rootOf(tab: Tab): Route {
  return TABS.find((item) => item.tab === tab)?.root ?? { name: 'home' };
}

function same(a: Route, b: Route): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type NavAction =
  | { type: 'push'; route: Route }
  | { type: 'replace'; route: Route }
  | { type: 'back' }
  | { type: 'tab'; tab: Tab }
  | { type: 'reset'; route: Route };

/** Returns the next stack. `back` on Home's root returns the same array (the shell lets the OS close). */
export function reduce(stack: Route[], action: NavAction): Route[] {
  const top = stack[stack.length - 1];
  switch (action.type) {
    case 'push': {
      // A tab root reached through `navigate` behaves like tapping the tab,
      // so the old screens do not pile up behind it.
      const asRoot = TABS.find((item) => same(item.root, action.route));
      if (asRoot) return reduce(stack, { type: 'tab', tab: asRoot.tab });
      if (top && same(top, action.route)) return stack;
      return [...stack, action.route];
    }
    case 'replace':
      return stack.length === 0 ? [action.route] : [...stack.slice(0, -1), action.route];
    case 'back': {
      if (stack.length > 1) return stack.slice(0, -1);
      if (top && top.name !== 'home') return [{ name: 'home' }];
      return stack;
    }
    case 'tab': {
      const root = rootOf(action.tab);
      if (action.tab === 'home') return [root];
      return [{ name: 'home' }, root];
    }
    case 'reset':
      return [action.route];
  }
}

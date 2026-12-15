/**
 * The four spaces a student can start in. Copy and rules match the web
 * (apps/web/src/lib/paths.ts and routes/Onboarding.tsx).
 */
import type { Route } from './deepLink';

export type PreferredPath = 'academia' | 'skills' | 'opportunities' | 'campus';

export const PATH_OPTIONS: ReadonlyArray<{
  value: PreferredPath;
  label: string;
  summary: string;
  next: readonly string[];
}> = [
  {
    value: 'academia',
    label: 'Academia',
    summary: 'Your courses, materials and CBT practice.',
    next: [
      'Choose your university, department and courses.',
      'Read materials and practise CBT for those courses.',
      'Verification stays separate from coursework.',
    ],
  },
  {
    value: 'skills',
    label: 'Skills',
    summary: 'Short lessons, practice and a path you can finish.',
    next: [
      'Open the published skills catalogue.',
      'Follow a path one lesson at a time.',
      'Verification comes from an assessment, not a finished lesson.',
    ],
  },
  {
    value: 'opportunities',
    label: 'Opportunities',
    summary: 'Work that fits what you have proved.',
    next: [
      'Matching uses the skills you have already proved.',
      'Open a role to see why you fit and what is missing.',
      'Applications and their notes stay in your record.',
    ],
  },
  {
    value: 'campus',
    label: 'Campus',
    summary: 'Your university information and map points.',
    next: [
      'Choose the university whose campus you want to read.',
      'Campus shows live information and map points for it.',
      'You can add courses later without losing this choice.',
    ],
  },
];

export function isPreferredPath(value: string | null | undefined): value is PreferredPath {
  return value === 'academia' || value === 'skills' || value === 'opportunities' || value === 'campus';
}

/** Academia needs courses; Campus needs a university. Skills and Opportunities finish at the choice. */
export function pathNeedsStudies(value: string | null | undefined): boolean {
  return value === 'academia' || value === 'campus';
}

export function pathRoute(value: PreferredPath): Route {
  switch (value) {
    case 'academia':
      return { name: 'academia' };
    case 'skills':
      return { name: 'skills' };
    case 'opportunities':
      return { name: 'opportunities' };
    case 'campus':
      return { name: 'campus' };
  }
}

/**
 * Hand-written contracts for endpoints the V2 API is gaining in parallel
 * (Discover, Gigs, multi-university campus maps). They are not in
 * `@nelavista/api-client` yet; at merge these names are swapped for the
 * generated types, so keep them matching the schema component names.
 *
 * All paths are under `/v1` and need a signed-in user.
 */

// Discover, Gigs and Campus maps come from the generated client: the API is the
// contract, and the typecheck fails if a screen reads a field the API lacks.
export type {
  CampusMapOut,
  CampusUniversityListOut,
  DiscoverCardOut,
  DiscoverDetailOut,
  DiscoverListOut,
  DiscoverMineOut,
  GigCardOut,
  GigDetailOut,
  GigListOut,
  GigMineOut,
} from '@nelavista/api-client';

export type DiscoverStatus = 'open' | 'closing_soon' | 'closed';

export type DiscoverReportReason = 'expired' | 'broken_link' | 'wrong_info' | 'scam' | 'other';

/** `POST /discover/{slug}/report` body. */
export type DiscoverReportIn = { reason: DiscoverReportReason; details?: string };

export type SavedOut = { saved: boolean };
export type AppliedOut = { applied: boolean };
export type CreatedOut = { id: number };

// Onboarding pickers (schemas CourseOut, SemesterOut, SubdivisionOut in the
// OpenAPI document; not yet re-exported by @nelavista/api-client).
export type OnboardingCourseOut = {
  id: number;
  code: string;
  title: string;
  level: number | null;
  semester: string | null;
  course_type: string | null;
  description: string | null;
  source: string;
};
export type OnboardingSemesterOut = { id: number; name: string; ordinal: number; session_id: number };
export type SubdivisionOut = { id: number; name: string };

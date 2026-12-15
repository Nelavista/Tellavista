/**
 * Hand-written contracts for endpoints the V2 API is gaining in parallel
 * (Discover, Gigs, multi-university campus maps). They are not in
 * `@nelavista/api-client` yet; at merge these names are swapped for the
 * generated types, so keep them matching the schema component names.
 *
 * All paths are under `/v1` and need a signed-in user.
 */

export type DiscoverStatus = 'open' | 'closing_soon' | 'closed';

/** `GET /discover` row. `deadline` is an ISO date (YYYY-MM-DD). */
export type DiscoverCardOut = {
  id: number;
  slug: string;
  title: string;
  organization: string;
  summary: string | null;
  category: string;
  location_scope: string;
  location: string | null;
  delivery_format: string | null;
  deadline: string | null;
  is_rolling: boolean;
  deadline_note: string | null;
  status: DiscoverStatus;
  verification_status: string;
  is_partner: boolean;
  featured: boolean;
  saved: boolean;
  applied: boolean;
};

/** `GET /discover/{slug}`; 404 code `discover_not_found`. */
export type DiscoverDetailOut = DiscoverCardOut & {
  description: string | null;
  eligibility: string | null;
  benefits: string | null;
  requirements: string | null;
  application_steps: string | null;
  eligible_summary: string | null;
  application_url: string | null;
  official_website: string | null;
  source_url: string | null;
  partner_note: string | null;
  tags: string[];
  levels: string[];
  disciplines: string[];
  verified_at: string | null;
  last_checked_at: string | null;
};

/** `GET /discover` and `GET /discover/archive`. */
export type DiscoverListOut = {
  opportunities: DiscoverCardOut[];
  categories: string[];
};

/** `GET /discover/mine`. */
export type DiscoverMineOut = {
  saved: DiscoverCardOut[];
  applied: DiscoverCardOut[];
};

export type DiscoverReportReason = 'expired' | 'broken_link' | 'wrong_info' | 'scam' | 'other';

/** `POST /discover/{slug}/report` body. */
export type DiscoverReportIn = { reason: DiscoverReportReason; details?: string };

export type SavedOut = { saved: boolean };
export type AppliedOut = { applied: boolean };
export type CreatedOut = { id: number };

/** `GET /gigs` row. Pay is in WHOLE currency units, not minor units. */
export type GigCardOut = {
  id: number;
  slug: string;
  title: string;
  organization: string;
  organization_logo_url: string | null;
  summary: string | null;
  category: string;
  skills: string[];
  pay_min: number | null;
  pay_max: number | null;
  currency: string | null;
  pay_type: string;
  pay_text: string | null;
  work_type: string | null;
  location_type: string;
  location: string | null;
  deadline: string | null;
  posted_at: string | null;
  status: 'open' | 'closed';
  featured: boolean;
  saved: boolean;
  applied: boolean;
  provider: { slug: string; name: string; attribution_text: string | null };
};

/** `GET /gigs/{slug}`. */
export type GigDetailOut = GigCardOut & {
  description: string | null;
  requirements: string | null;
  eligibility: string | null;
  application_url: string | null;
  source_url: string | null;
  last_verified_at: string | null;
};

/** `GET /gigs`. */
export type GigListOut = {
  gigs: GigCardOut[];
  categories: string[];
};

/** `GET /gigs/mine`. */
export type GigMineOut = {
  saved: GigCardOut[];
  applied: GigCardOut[];
};

/** `GET /campus/universities`. */
export type CampusUniversityListOut = {
  universities: Array<{
    id: number;
    name: string;
    short_name: string | null;
    has_map: boolean;
    location_count: number;
  }>;
  default_university_id: number | null;
};

/** `GET /campus/universities/{university_id}/map?category=`. */
export type CampusMapOut = {
  university: { id: number; name: string };
  map: {
    center_lat: number;
    center_lng: number;
    zoom: number;
    bounds: { south: number; west: number; north: number; east: number } | null;
    tile_attribution: string;
  } | null;
  categories: string[];
  locations: Array<{
    id: number;
    title: string;
    category: string;
    body: string | null;
    latitude: number | null;
    longitude: number | null;
  }>;
};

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

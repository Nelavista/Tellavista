/** Labels and link rules shared by the Discover screens. */

const CATEGORY_LABELS: Record<string, string> = {
  scholarship: 'Scholarship',
  fellowship: 'Fellowship',
  competition: 'Competition',
  hackathon: 'Hackathon',
  internship: 'Internship',
  campus_ambassador: 'Campus ambassador',
  bootcamp: 'Bootcamp',
  training: 'Training',
  leadership: 'Leadership',
  entrepreneurship: 'Entrepreneurship',
  volunteering: 'Volunteering',
  exchange: 'Exchange',
  grant: 'Grant or prize',
  challenge: 'Challenge',
  other: 'Other',
};

/** A readable label for a taxonomy key; unknown keys are humanised, not hidden. */
export function labelFor(key: string): string {
  return CATEGORY_LABELS[key] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/** "15 December 2026" from an ISO date, without a timezone shift. */
export function formatDiscoverDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Only a full http(s) link is ever rendered as an outbound link. The API already
 * refuses anything else; this is the second lock on the same door.
 */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

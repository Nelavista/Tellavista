/**
 * Small, shared helpers for the Gigs screens. Availability and pay wording come
 * from the API; these only pick a badge tone, join a meta line and refuse any
 * link that is not http(s).
 */
import type { GigCardOut } from '@nelavista/api-client';

export const AVAILABILITY_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'danger'> = {
  open: 'success',
  closing_soon: 'warning',
  unknown: 'neutral',
  closed: 'danger',
  expired: 'danger',
};

const WHERE: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

export function gigMeta(gig: GigCardOut): string {
  const where = WHERE[gig.location_type] ?? 'Remote';
  return [gig.organization, gig.location ? `${where} · ${gig.location}` : where, gig.pay_label]
    .filter(Boolean)
    .join(' · ');
}

/** The URL itself when it is an absolute http(s) link, otherwise null. */
export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Labels and link rules shared by the Discover screens. */
import type { DiscoverFundingOut } from '@nelavista/api-client';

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

/** "18:00" -> "6:00 pm". Closing times are stored as 24-hour HH:MM in WAT. */
export function formatClosingTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** "15 January 2027, 6:00 pm WAT", or just the date when no closing time is known. */
export function formatDeadline(iso: string, time?: string | null): string {
  const day = formatDiscoverDate(iso);
  return time ? `${day}, ${formatClosingTime(time)} WAT` : day;
}

/** "3 days left" / "Closing today", for a listing in its last 14 days. */
export function daysLeftLabel(days: number | null | undefined): string | null {
  if (days === null || days === undefined) return null;
  if (days === 0) return 'Closing today';
  return `${days} day${days === 1 ? '' : 's'} left`;
}

/** "Up to ₦50 million grant" — the amount (formatted by the API) and the type. */
export function fundingHeadline(funding: DiscoverFundingOut): string {
  const type = funding.type_label.toLowerCase();
  return funding.amount_text ? `${funding.amount_text} ${type}` : funding.type_label;
}

/** The student filter for money: the API's `funding` query values. */
export const FUNDING_FILTERS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'any', label: 'Offers money' },
  { value: 'non_dilutive', label: 'No equity, no repayment' },
  { value: 'dilutive', label: 'Takes equity' },
  { value: 'debt', label: 'Must be repaid' },
];

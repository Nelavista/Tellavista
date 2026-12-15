/**
 * Which versioned documents a student still has to accept.
 *
 * Same rule as the web `ConsentGate`: for each versioned document, the latest
 * granted consent must carry the current published version. A withdrawn or
 * older acceptance does not count.
 */
export const VERSIONED_DOCUMENTS = [
  { kind: 'terms_of_service', label: 'Terms of Service', path: '/legal/terms' },
  { kind: 'privacy_policy', label: 'Privacy Notice', path: '/legal/privacy' },
] as const;

export type VersionedDocument = (typeof VERSIONED_DOCUMENTS)[number];

export type ConsentRow = {
  kind: string;
  document_version: string;
  granted: boolean;
  created_at: string;
};

function latestGranted(rows: ConsentRow[], kind: string): ConsentRow | null {
  return rows
    .filter((row) => row.kind === kind && row.granted)
    .reduce<ConsentRow | null>((latest, row) => (!latest || row.created_at > latest.created_at ? row : latest), null);
}

export function outdatedConsents(rows: ConsentRow[], currentVersion: string): VersionedDocument[] {
  return VERSIONED_DOCUMENTS.filter((doc) => latestGranted(rows, doc.kind)?.document_version !== currentVersion);
}

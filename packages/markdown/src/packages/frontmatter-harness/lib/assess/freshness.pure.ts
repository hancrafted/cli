import { parseDocument } from '../../../foundation/read-corpus.ts';
import type { AssessEvidence } from '../../../response-contract/index.ts';
import { resolveAddress } from '../check/field-address.pure.ts';
import type { Freshness } from './assess.types.ts';

export const STALE_AFTER = 'stale_after';

function claimWritten(text: string): string | undefined {
  const data = parseDocument(text).frontmatter;
  if (data.kind !== 'mapping') return undefined;

  const resolved = resolveAddress(STALE_AFTER, data.data);
  if (resolved.kind !== 'sites') return undefined;

  const site = resolved.sites[0];
  if (site === undefined || !site.present) return undefined;
  return typeof site.value === 'string' && site.value !== '' ? site.value : undefined;
}

export function freshnessOf(text: string, now: string): Freshness {
  const claim = claimWritten(text);
  if (claim === undefined) return { state: 'unassessable' };

  const expiry = Date.parse(claim);
  const instant = Date.parse(now);
  if (!Number.isFinite(expiry) || !Number.isFinite(instant)) return { state: 'unassessable' };

  const evidence: AssessEvidence = { field: STALE_AFTER, value: claim };
  return instant >= expiry ? { state: 'stale', evidence } : { state: 'fresh', evidence };
}

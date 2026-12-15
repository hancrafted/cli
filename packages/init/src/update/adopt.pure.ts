import { canonical } from './canonical.pure.ts';
import type { Digester } from './digest.types.ts';
import type { AdoptReport, Fit, Fitted } from './adopt.types.ts';
import type { Part } from './part.types.ts';
import type { Entry } from './reconcile.types.ts';
import { diffOf } from './report.pure.ts';

export function fitOf(part: Part, current: string | undefined, digest: Digester): Fit | undefined {
  if (!('text' in part.shipped)) return undefined;
  if (current === undefined) return 'missing';
  if (part.policy === 'union') return 'match';
  return digest(canonical(part.locator, part.shipped.text)) === digest(current) ? 'match' : 'differs';
}

type TextOf = (path: string) => string | undefined;

function linesOf({ entry, fit }: Fitted, entries: readonly Entry[], textOf: TextOf): string[] {
  const head = `${fit} ${entry.part.key}`;
  return fit === 'differs' ? [head, ...diffOf(entry, entries, textOf)] : [head];
}

export function adoptReport(entries: readonly Entry[], textOf: TextOf, digest: Digester): AdoptReport {
  const fitted = entries.flatMap((entry): Fitted[] => {
    const fit = fitOf(entry.part, entry.current, digest);
    return fit === undefined ? [] : [{ entry, fit }];
  });
  const count = (wanted: Fit): number => fitted.filter(({ fit }) => fit === wanted).length;
  return {
    lines: fitted.flatMap((one) => linesOf(one, entries, textOf)),
    match: count('match'),
    differs: count('differs'),
    missing: count('missing'),
  };
}

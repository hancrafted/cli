import type { BarConfig, PartConfig, TriageConfig } from '../config/config.types.ts';
import type { PartVerdict, Verdict, Version } from '../record/verdict.types.ts';
import { barText } from '../standing/in-ledger.pure.ts';
import type { Earned, Fallen } from '../standing/ledger.types.ts';
import type { PartFacts, PartSeen, ScoreOfVersion } from '../standing/standing.types.ts';
import { evidenceDocument } from './evidence-fixtures.pure.ts';
import { configDocument } from './triage-fixtures.pure.ts';

export const day = (number: number): string => `2026-12-${String(number).padStart(2, '0')}T00:00:00.000Z`;

export const SINCE = day(10);

export const NOW = day(20);

export const VERSION: Version = { agent: 'copilot', model: 'm1', effort: null, skillHash: 's', fieldsHash: 'f' };

export const verdict = (ticket: number, found: Verdict, changes: Partial<PartVerdict> = {}): PartVerdict => ({
  ...{ decision: `${ticket}`, ticket: String(ticket), part: 'closing', version: VERSION },
  ...{ time: day(15), verdict: found },
  ...changes,
});

export const scoreAt = (at: string, changes: Partial<ScoreOfVersion> = {}): ScoreOfVersion => ({
  ...{ score: 'labels', version: VERSION, setHash: 'set', at, met: true, progress: 'all' },
  ...changes,
});

export function earnedAt(at: string, bar: BarConfig, changes: Partial<Earned> = {}): Earned {
  const setHash = bar.score === undefined ? {} : { setHash: 'set' };
  const entry = { kind: 'earned' as const, part: 'closing', at, version: VERSION, bar: barText(bar), ...setHash };
  return { ...entry, proof: { from: at }, ...changes };
}

export const fallenAt = (at: string, changes: Partial<Fallen> = {}): Fallen => ({
  ...{ kind: 'fallen', part: 'closing', at, version: VERSION, why: 'it was wrong' },
  ...changes,
});

const closingPart = (bar: BarConfig | undefined, changes: Partial<PartConfig>): PartConfig => ({
  ...{ transitions: ['done'], step: 2, since: SINCE },
  ...(bar === undefined ? {} : { bar }),
  ...changes,
});

interface Seed {
  readonly bar?: BarConfig;
  readonly part?: Partial<PartConfig>;
  readonly parts?: TriageConfig['parts'];
  readonly seen?: Partial<PartSeen>;
  readonly facts?: Partial<PartFacts>;
}

export function partFactsOf({ bar, part = {}, parts = {}, seen, facts = {} }: Seed): PartFacts {
  const all = { closing: closingPart(bar, part), ...parts };
  const config = { ...evidenceDocument(configDocument()), parts: all } as unknown as TriageConfig;
  const bars = Object.entries(config.parts).flatMap(([name, each]) =>
    each.bar === undefined ? [] : [[name, barText(each.bar)] as const],
  );
  return {
    ...{ config, version: VERSION, bars: Object.fromEntries(bars), measured: [], problems: {} },
    ...{ setHashes: { labels: 'set', checks: 'set' }, unreadable: [], entries: [], brokenEntries: [] },
    seen: { closing: { verdicts: [], settled: [], ...seen } },
    ...facts,
  };
}

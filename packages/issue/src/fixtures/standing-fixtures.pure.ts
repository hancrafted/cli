import { fieldsText, messageWithoutTicket } from '../triage/message.pure.ts';
import type { BarConfig, PartConfig } from '../config/config.types.ts';
import { barText } from '../standing/in-ledger.pure.ts';
import type { Earned } from '../standing/ledger.types.ts';
import type { EarnedSeed, ScoreSeed } from './standing-fixtures.types.ts';

export const MODEL = 'm1';

export const SET_TEXT = JSON.stringify({
  codeAt: 'c0ffee00',
  bars: { type: 1 },
  keywords: {},
  cases: [
    {
      id: '1',
      ticket: {
        id: '1',
        title: 't',
        body: 'b',
        labels: [],
        open: false,
        author: 'octocat',
        updatedAt: '2026-01-01T00:00:00Z',
        comments: [],
      },
      expected: { type: { must: ['bug'], may: ['bug'] } },
      source: { url: 'https://github.com/octocat/tools/issues/1', commits: [] },
    },
  ],
});

export function scoreText({
  hash,
  fields,
  skill,
  at = '2026-11-01T00:00:00Z',
  model = MODEL,
  right = true,
  effort,
  set = SET_TEXT,
}: ScoreSeed) {
  const choice = { value: right ? 'bug' : 'feature', reason: 'r', quote: 'q' };
  return JSON.stringify({
    at,
    hancrafted: '0.0.0',
    hashes: {
      set: hash.sha256(set),
      config: hash.sha256(fieldsText(fields)),
      skill: hash.sha256(skill),
      message: hash.sha256(messageWithoutTicket(skill, fields)),
    },
    agent: 'copilot',
    standIn: false,
    model,
    effort: effort ?? null,
    codeAt: 'c0ffee00',
    selected: ['1'],
    complete: true,
    results: { '1': { agent: { kind: 'proposed', proposal: { fields: { type: [choice] } } } } },
  });
}

const isMetByScore = (part: PartConfig): part is PartConfig & { readonly bar: BarConfig } =>
  part.bar?.score === 'labels' && part.bar.confirmed === undefined;

export function earnedEntries({
  hash,
  parts,
  fields,
  skill,
  at = '2026-11-02T00:00:00Z',
  model = MODEL,
  effort,
}: EarnedSeed) {
  const version = {
    ...{ agent: 'copilot', model, effort: effort ?? null },
    ...{ skillHash: hash.sha256(skill), fieldsHash: hash.sha256(fieldsText(fields)) },
  };
  return Object.entries(parts).flatMap(([part, config]): Earned[] => {
    if (!isMetByScore(config)) return [];
    const bar = hash.sha256(barText(config.bar));
    return [{ kind: 'earned', part, at, version, bar, setHash: hash.sha256(SET_TEXT), proof: { from: at } }];
  });
}

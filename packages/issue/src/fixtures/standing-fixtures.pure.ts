import { fieldsText } from '../triage/message.pure.ts';
import type { ScoreSeed } from './standing-fixtures.types.ts';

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
}: ScoreSeed) {
  const choice = { value: right ? 'bug' : 'feature', reason: 'r', quote: 'q' };
  return JSON.stringify({
    at,
    hancrafted: '0.0.0',
    hashes: {
      set: hash.sha256(SET_TEXT),
      config: hash.sha256(fieldsText(fields)),
      skill: hash.sha256(skill),
      message: 'm',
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

import type { Expectation, ScoreCase } from '../score/score.types.ts';
import type { Expected } from './score-fixtures.types.ts';
import { waitingTicket } from './triage-fixtures.pure.ts';

const exactly = (...values: string[]): Expectation => ({ must: values, may: values });

function scoreCase(number: number, title: string, { type, domain }: Expected): ScoreCase {
  const { ownComments: _, ...ticket } = waitingTicket({
    id: String(number),
    title,
    body: `Body of ${title}.`,
    author: 'maintainer',
    comments: [],
  });
  return {
    id: `case-0${number}`,
    ticket,
    expected: { type: exactly(type), domain },
    source: { url: `https://github.com/octocat/tools/issues/${number}0`, commits: ['abc1234'] },
  };
}

export const scoreSet = () => ({
  codeAt: 'c0de000000000000000000000000000000000000',
  bars: { type: 3, domain: 3 },
  keywords: {
    type: { bug: ['broken'], feature: ['add'] },
    domain: { markdown: ['markdown'], slots: ['slot', 'slot pool'] },
  },
  cases: [
    scoreCase(1, 'The markdown check is broken', { type: 'bug', domain: exactly('markdown') }),
    scoreCase(2, 'Add a slot command', { type: 'feature', domain: { must: ['slots'], may: ['markdown', 'slots'] } }),
    scoreCase(3, 'Tidy the workflow', { type: 'bug', domain: exactly('none') }),
    scoreCase(4, 'Add an option', { type: 'feature', domain: exactly('markdown') }),
  ],
});

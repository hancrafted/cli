import { configDocument, goodAnswer, waitingTicket } from '../../fixtures/triage-fixtures.pure.ts';
import { evidenceDocument } from '../../fixtures/evidence-fixtures.pure.ts';

export const BUG_BEFORE = 'a'.repeat(40);

export const BUG_AFTER = 'b'.repeat(40);

const PLAIN_BEFORE = 'c'.repeat(40);

const PLAIN_AFTER = 'd'.repeat(40);

export const CHECK = 'test -e fixed && exit 10\nexit 20';

export const GONE = 'test -e thing || exit 10\nexit 20';

const caseOf = (id: string, bug: boolean, [before, after]: readonly [string, string]) => {
  const { title, body } = waitingTicket();
  return {
    id,
    bug,
    seen: bug,
    repository: 'tools',
    before,
    after,
    ticket: { title, body: `${body}\nIt also takes 40 seconds.` },
    source: { url: `https://github.com/octocat/tools/issues/${id.slice(-1)}` },
  };
};

export const replaySet = () => ({
  prepare: { tools: ['make'] },
  bars: { bugs: 1, unconfirmed: 0 },
  cases: [caseOf('case-01', true, [BUG_BEFORE, BUG_AFTER]), caseOf('case-02', false, [PLAIN_BEFORE, PLAIN_AFTER])],
});

export const replayConfig = () => evidenceDocument(configDocument());

export const evidenceOf = (changes: Readonly<Record<string, unknown>> = {}) => ({
  check: { script: CHECK, covers: 'the dead link' },
  wanted: { quote: 'the link is dead', source: 'ticket' },
  revert: { easy: true, reason: 'one commit' },
  ...changes,
});

export const answerWith = (evidence: Readonly<Record<string, unknown>>) =>
  JSON.stringify({ ...goodAnswer(), evidence });

export const isAfter = (commit: string): boolean => commit === BUG_AFTER || commit === PLAIN_AFTER;

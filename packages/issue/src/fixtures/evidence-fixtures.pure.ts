import { configDocument, goodAnswer } from './triage-fixtures.pure.ts';

export const CHECK_SCRIPT = 'test -e done && exit 10\nexit 20';

export const GONE_SCRIPT = 'test -e the-check || exit 10\nexit 20';

export const DECISION_FILE = 'docs/links.md';

export const DECISION_LINE = 'Never fetch a link from the network.';

type Document = ReturnType<typeof configDocument>;

const moves = {
  'needs-refinement': 'human',
  'ready-for-agent': 'triage',
  done: 'triage',
  'no-longer-applicable': 'triage',
};

const states = () => ({
  'needs-triage': { label: 'needs-triage', meaning: 'waits for triage', moves },
  'needs-refinement': { label: 'needs-refinement', meaning: 'say more', when: 'otherwise', moves: {} },
  'ready-for-agent': { label: 'ready-for-agent', meaning: 'an agent can build it', when: 'ready', moves: {} },
  done: { meaning: 'already solved', closes: 'completed', when: 'solved', moves: {} },
  'no-longer-applicable': { meaning: 'gone', closes: 'not planned', when: 'gone', moves: {} },
});

export function evidenceDocument(document: Document) {
  return {
    ...document,
    states: states(),
    parts: { ...document.parts, closing: { moves: ['done', 'no-longer-applicable'], step: 1 } },
    decisions: ['docs/**/*.md'],
    prepare: ['npm ci'],
  };
}

export const goodEvidence = () => ({
  check: { script: CHECK_SCRIPT, covers: 'the dead link' },
  wanted: { quote: 'the link is dead', source: 'ticket' },
  revert: { easy: true, reason: 'one commit in the check' },
});

export const evidenceAnswer = (changes: Readonly<Record<string, unknown>> = {}) => ({
  ...goodAnswer(),
  evidence: { ...goodEvidence(), ...changes },
});

import { configDocument, goodAnswer } from './triage-fixtures.pure.ts';

export const CHECK_SCRIPT = 'test -e done && exit 10\nexit 20';

export const GONE_SCRIPT = 'test -e the-check || exit 10\nexit 20';

export const DECISION_FILE = 'docs/links.md';

export const DECISION_LINE = 'Never fetch a link from the network.';

type Document = ReturnType<typeof configDocument>;

const transitions = [
  { to: 'needs-refinement', by: 'human', guard: 'otherwise' },
  { to: 'ready-for-agent', by: 'triage', guard: 'ready' },
  { to: 'done', by: 'triage', guard: 'solved' },
  { to: 'no-longer-applicable', by: 'triage', guard: 'gone' },
];

const states = () => ({
  'needs-triage': { label: 'needs-triage', meaning: 'waits for triage', transitions },
  'needs-refinement': { label: 'needs-refinement', meaning: 'say more', transitions: [] },
  'ready-for-agent': { label: 'ready-for-agent', meaning: 'an agent can build it', transitions: [] },
  done: { meaning: 'already solved', closeAs: 'completed', transitions: [] },
  'no-longer-applicable': { meaning: 'gone', closeAs: 'not planned', transitions: [] },
});

export function evidenceDocument(document: Document) {
  return {
    ...document,
    states: states(),
    parts: { ...document.parts, closing: { transitions: ['done', 'no-longer-applicable'], step: 1 } },
    decisions: ['docs/**/*.md'],
    prepare: ['npm ci'],
  };
}

const goodEvidence = () => ({
  check: { script: CHECK_SCRIPT, covers: 'the dead link' },
  wanted: { quote: 'the link is dead', source: 'ticket' },
  revert: { easy: true, reason: 'one commit in the check' },
});

export const evidenceAnswer = (changes: Readonly<Record<string, unknown>> = {}) => ({
  ...goodAnswer(),
  evidence: { ...goodEvidence(), ...changes },
});

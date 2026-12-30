import { describe, expect, it } from 'vitest';
import { projectConfigWithEvidence } from '../fixtures/project-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { parseConfig } from './parse-config.pure.ts';

type Document = ReturnType<typeof configDocument>;

type States = Record<string, Record<string, unknown>>;

const withGuards = (guards: Readonly<Record<string, string>>, extra: object = {}): object => {
  const document: Document = configDocument();
  const given = document.states as unknown as States;
  const transitions = Object.entries(guards).map(([to, guard]) => ({ to, by: 'human', guard }));
  const states: States = {
    ...given,
    'needs-triage': { ...given['needs-triage'], transitions },
    'needs-refinement': { label: 'needs-refinement', meaning: 'm', transitions: [] },
    'no-longer-applicable': { meaning: 'm', closeAs: 'not planned', transitions: [] },
  };
  return { ...document, states, ...extra };
};

const ALL = {
  done: 'solved',
  'no-longer-applicable': 'gone',
  'ready-for-agent': 'ready',
  'needs-refinement': 'otherwise',
};

const BUG = configDocument().fields.type.values.bug;

const problemsOf = (document: object): readonly string[] => {
  const parsed = parseConfig(document);
  return parsed.kind === 'refused' ? parsed.problems : [];
};

describe('success cases', () => {
  it('reads a transition for each outcome, the documents that hold decisions and the commands that prepare', () => {
    // ARRANGE
    const document = withGuards(ALL, { decisions: ['docs/**/*.md'], prepare: ['npm ci'] });
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });

  it('reads the keys of a project and those for evidence together', () => {
    // ARRANGE
    const document = projectConfigWithEvidence();
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });

  it('reads a config in which no transition has a guard, so that triage asks for no evidence', () => {
    // ARRANGE
    const document = withGuards({});
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toEqual([]);
  });
});

describe('failure cases', () => {
  const at = (index: number) => `states.needs-triage.transitions[${index}]`;
  const leadsTo = (state: string, guard: string) =>
    `states.${state}.closeAs: a state that a transition with guard: ${guard} leads to`;
  it.each([
    [{ ...ALL, done: 'finished' }, `${at(0)}.guard: must be one of "solved", "gone", "ready", "otherwise"`],
    [{ done: 'solved' }, 'states.needs-triage.transitions: no transition has guard: gone'],
    [{ ...ALL, done: 'gone' }, `${at(1)}.guard: "gone" is already the guard of ${at(0)}`],
    [{ ...ALL, 'needs-triage': 'otherwise' }, `${at(4)}.guard: the waiting state is no outcome`],
    [
      { ...ALL, done: 'otherwise', 'needs-refinement': 'solved' },
      `${leadsTo('needs-refinement', 'solved')} closes the ticket, so it needs closeAs`,
    ],
    [
      { ...ALL, 'no-longer-applicable': 'ready', 'ready-for-agent': 'gone' },
      `${leadsTo('ready-for-agent', 'gone')} closes the ticket, so it needs closeAs`,
    ],
    [
      { ...ALL, 'no-longer-applicable': 'ready', 'ready-for-agent': 'gone' },
      `${leadsTo('no-longer-applicable', 'ready')} closes no ticket`,
    ],
  ])('refuses %j', (guards, expected) => {
    // ARRANGE
    const document = withGuards(guards);
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toContain(expected);
  });

  it.each([
    [{ decisions: 'docs/**' }, 'decisions: must be a list'],
    [{ prepare: [''] }, 'prepare[0]: must be a text that is not empty'],
  ])('refuses %j beside the states', (extra, expected) => {
    // ARRANGE
    const document = withGuards(ALL, extra);
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toContain(expected);
  });
});

describe('edge cases', () => {
  it('names each wrong key of a project and of evidence with its path', () => {
    // ARRANGE
    const { list, prepare, ...document } = projectConfigWithEvidence();
    const states = { ...document.states, ready: { ...document.states.ready, wen: 'ready' } };
    const team = { ...document.fields.team, rule: ['x'] };
    const ticketFile = { ...document.ticketFile, titel: 'subject' };
    const broken = {
      ...document,
      states,
      fields: { ...document.fields, team },
      ticketFile,
      lists: list,
      prepares: prepare,
    };
    // ACT
    const problems = problemsOf(broken);
    // ASSERT
    expect(problems).toEqual(
      expect.arrayContaining([
        'config: unknown key "lists"',
        'config: unknown key "prepares"',
        'states.ready: unknown key "wen"',
        'fields.team: unknown key "rule"',
        'ticketFile: unknown key "titel"',
      ]),
    );
  });

  it.each([
    ['no field type', { kind: configDocument().fields.type }],
    ['a type without the value bug', { type: { ...configDocument().fields.type, values: { defect: BUG } } }],
  ])('refuses a state for ready bugs with %s', (_name, fields) => {
    // ARRANGE
    const document = withGuards(ALL, { fields: { ...configDocument().fields, type: undefined, ...fields } });
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toContain(
      'fields.type.values.bug: missing, and states.needs-triage.transitions[2].guard: ready needs it',
    );
  });

  it('names each outcome that no transition has, once one transition has one', () => {
    // ARRANGE
    const document = withGuards({ done: 'solved', 'ready-for-agent': 'ready' });
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toEqual([
      'states.needs-triage.transitions: no transition has guard: gone',
      'states.needs-triage.transitions: no transition has guard: otherwise',
    ]);
  });
});

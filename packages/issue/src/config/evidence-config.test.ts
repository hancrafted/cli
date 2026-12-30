import { describe, expect, it } from 'vitest';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { parseConfig } from './parse-config.pure.ts';

type Document = ReturnType<typeof configDocument>;

type States = Record<string, Record<string, unknown>>;

const withWhen = (when: Readonly<Record<string, string>>, extra: object = {}): object => {
  const document: Document = configDocument();
  const states: States = {
    ...(document.states as unknown as States),
    'needs-refinement': { label: 'needs-refinement', meaning: 'm', moves: {} },
    'no-longer-applicable': { meaning: 'm', closes: 'not planned', moves: {} },
  };
  for (const [name, outcome] of Object.entries(when)) states[name] = { ...states[name], when: outcome };
  return { ...document, states, ...extra };
};

const ALL = {
  done: 'solved',
  'no-longer-applicable': 'gone',
  'ready-for-agent': 'ready',
  'needs-refinement': 'otherwise',
};

const problemsOf = (document: object): readonly string[] => {
  const parsed = parseConfig(document);
  return parsed.kind === 'refused' ? parsed.problems : [];
};

describe('success cases', () => {
  it('reads a state for each outcome, the documents that hold decisions and the commands that prepare', () => {
    // ARRANGE
    const document = withWhen(ALL, { decisions: ['docs/**/*.md'], prepare: ['npm ci'] });
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });

  it('reads a config in which no state says when, so that triage asks for no evidence', () => {
    // ARRANGE
    const document = withWhen({});
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    [{ ...ALL, done: 'finished' }, 'states.done.when: must be one of "solved", "gone", "ready", "otherwise"'],
    [{ done: 'solved' }, 'states: no state says when: gone'],
    [{ ...ALL, done: 'gone' }, 'states.no-longer-applicable.when: "gone" is already said by states.done'],
    [{ ...ALL, 'needs-triage': 'otherwise' }, 'states.needs-triage.when: the waiting state is no outcome'],
  ])('refuses %j', (when, expected) => {
    // ARRANGE
    const document = withWhen(when);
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
    const document = withWhen(ALL, extra);
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toContain(expected);
  });
});

describe('edge cases', () => {
  it('names each outcome that no state says, once one state says one', () => {
    // ARRANGE
    const document = withWhen({ done: 'solved', 'ready-for-agent': 'ready' });
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toEqual(['states: no state says when: gone', 'states: no state says when: otherwise']);
  });
});

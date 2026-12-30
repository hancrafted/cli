import { describe, expect, it } from 'vitest';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { parseConfig } from './parse-config.pure.ts';

const base = () => evidenceDocument(configDocument());

const problemsOf = (document: unknown): readonly string[] => {
  const parsed = parseConfig(document);
  return parsed.kind === 'refused' ? parsed.problems : [];
};

const withState = (name: keyof ReturnType<typeof base>['states'], changes: object) => {
  const document = base();
  return { ...document, states: { ...document.states, [name]: { ...document.states[name], ...changes } } };
};

describe('success cases', () => {
  it('reads transitions with who makes them and the guard, and a way back that only a person takes', () => {
    // ARRANGE
    const document = withState('done', { transitions: [{ to: 'needs-triage', by: 'human' }] });
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });
});

describe('failure cases', () => {
  it.each([
    ['moves', { moves: {} }, 'states.done.moves: this key is now states.done.transitions'],
    ['closes', { closes: 'completed' }, 'states.done.closes: this key is now states.done.closeAs'],
    ['when', { when: 'solved' }, 'states.done.when: this key is now the guard of a transition to this state'],
  ])('refuses the old key %s of a state and names the new one', (_name, old, expected) => {
    // ARRANGE
    const document = withState('done', old);
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toEqual([expected]);
  });

  it('refuses the old key of a part and names the new one', () => {
    // ARRANGE
    const document = base();
    const broken = { ...document, parts: { ...document.parts, closing: { moves: ['done'], step: 1 } } };
    // ACT
    const problems = problemsOf(broken);
    // ASSERT
    expect(problems).toEqual(['parts.closing.moves: this key is now parts.closing.transitions']);
  });

  it.each([
    [
      'a target that is no state',
      [{ to: 'gonne', by: 'human' }],
      'states.done.transitions[0].to: there is no state "gonne"',
    ],
    [
      'the same target twice',
      [
        { to: 'needs-triage', by: 'human' },
        { to: 'needs-triage', by: 'triage' },
      ],
      'states.done.transitions[1].to: "needs-triage" is already the target of states.done.transitions[0]',
    ],
    [
      'a guard outside the waiting state',
      [{ to: 'needs-triage', by: 'human', guard: 'ready' }],
      'states.done.transitions[0].guard: only a transition of the waiting state takes a guard',
    ],
    [
      'another who',
      [{ to: 'needs-triage', by: 'code' }],
      'states.done.transitions[0].by: must be one of "triage", "human"',
    ],
    ['a map in place of the list', { 'needs-triage': 'human' }, 'states.done.transitions: must be a list'],
  ])('refuses %s', (_name, transitions, expected) => {
    // ARRANGE
    const document = withState('done', { transitions });
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toContain(expected);
  });
});

describe('edge cases', () => {
  it('names every old key of a config at once, and nothing that only follows from them', () => {
    // ARRANGE
    const document = {
      ...base(),
      states: { done: { meaning: 'm', closes: 'completed', when: 'solved', moves: {} } },
    };
    // ACT
    const problems = problemsOf(document);
    // ASSERT
    expect(problems).toHaveLength(3);
  });
});

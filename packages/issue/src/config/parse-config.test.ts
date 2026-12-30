import { describe, expect, it } from 'vitest';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { parseConfig } from './parse-config.pure.ts';

type Change = (document: Record<string, unknown>) => unknown;

const problemsOf = (change: Change): readonly string[] => {
  const parsed = parseConfig(change(configDocument()));
  return parsed.kind === 'refused' ? parsed.problems : [];
};

const withAt = (document: unknown, [key = '', ...rest]: readonly string[], value: unknown): unknown => {
  const copy = { ...(document as Record<string, unknown>) };
  if (rest.length > 0) copy[key] = withAt(copy[key], rest, value);
  else if (value === undefined) delete copy[key];
  else copy[key] = value;
  return copy;
};

const set =
  (path: string, value: unknown): Change =>
  (document) =>
    withAt(document, path.split('.'), value);

const named =
  (path: string, name: string, value: unknown): Change =>
  (document) =>
    withAt(document, [...path.split('.'), name], value);

describe('success cases', () => {
  it('accepts the same value in two fields when their labels differ', () => {
    // ARRANGE
    const value = { meaning: 'm', example: 'e' };
    // ACT
    const problems = problemsOf(named('fields.domain.values', 'bug', value));
    // ASSERT
    expect(problems).toEqual([]);
  });

  it('reads every key of a full config', () => {
    // ARRANGE
    const document = configDocument();
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });

  it('reads a config without a tracker, which a JSON file does not need', () => {
    // ARRANGE
    const { tracker: _tracker, ...document } = configDocument();
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });
});

describe('failure cases', () => {
  const one = { meaning: 'm', example: 'e' };
  const closing = { meaning: 'm', closes: 'completed', moves: {} };
  const field = { meaning: 'm', choose: 'one', values: { other: one } };
  const BAD_NAMES: readonly (readonly [string, string])[] = [
    ['is empty', ''],
    ['is blank', ' \u200b'],
    ['holds a control character', 'a\u001bb'],
    ['holds a line break', 'a\nb'],
    ['holds a bidirectional character', 'a\u202eb'],
  ];
  const problemOfName = (path: string, name: string): string =>
    `${path}: the name ${JSON.stringify(name)} is blank or holds a control or bidirectional character`;
  const CHOOSE = 'fields.type.choose: must be one of "one", "some-or-none", "where-it-applies"';
  const REFUSED: readonly (readonly [string, Change, string])[] = [
    ['a document that is no map', () => 'states', 'config: must be a map'],
    ['an unknown key', set('colour', 'red'), 'config: unknown key "colour"'],
    ['an unknown key of a state', set('states.done.color', 'red'), 'states.done: unknown key "color"'],
    [
      'an unknown key of a value',
      set('fields.type.values.bug.weight', 1),
      'fields.type.values.bug: unknown key "weight"',
    ],
    [
      'a move to a state that does not exist',
      set('states.needs-triage.moves', { shipped: 'human' }),
      'states.needs-triage.moves.shipped: there is no state "shipped"',
    ],
    [
      'a mover that is neither triage nor human',
      set('states.needs-triage.moves', { done: 'anyone' }),
      'states.needs-triage.moves.done: must be one of "triage", "human"',
    ],
    ['a waiting state that is no state', set('waiting', 'inbox'), 'waiting: there is no state "inbox"'],
    [
      'a state that does not close and has no label',
      set('states.ready-for-agent.label', undefined),
      'states.ready-for-agent.label: a state that does not close needs a label',
    ],
    [
      'a waiting state without a label',
      set('waiting', 'done'),
      'waiting: the state "done" has no label, so no ticket can be in it',
    ],
    [
      'a value named none',
      set('fields.type.values', { none: one }),
      'fields.type.values.none: "none" is reserved for a ticket that no value fits',
    ],
    ['a field without values', set('fields.type.values', {}), 'fields.type.values: must not be empty'],
    [
      'two values with the same label',
      set('fields.concern.values', { bug: one }),
      'fields.concern.values.bug: the label "bug" is already used by fields.type.values.bug',
    ],
    [
      'a state and a value with the same label in another case',
      set('states.ready-for-agent.label', 'Feature'),
      'fields.type.values.feature: the label "feature" is already used by states.ready-for-agent',
    ],
    ['a way to choose that is unknown', set('fields.type.choose', 'two'), CHOOSE],
    [
      'a repository that is not owner/name',
      set('tracker.repository', '--web'),
      'tracker.repository: must be owner/name',
    ],
    ['a write right that is no boolean', set('writes.close', 'no'), 'writes.close: must be true or false'],
    ['a missing write right', set('writes.description', undefined), 'writes.description: must be true or false'],
    ['an empty meaning', set('fields.type.meaning', ' '), 'fields.type.meaning: must be a text that is not empty'],
    ['no field at all', set('fields', {}), 'fields: must not be empty'],
    ['no state at all', set('states', {}), 'states: must not be empty'],
    ['a key named as an object key', set('toString', 1), 'config: unknown key "toString"'],
    [
      'a way to close that is unknown',
      set('states.done.closes', 'merged'),
      'states.done.closes: must be one of "completed", "not planned"',
    ],
    [
      'an empty prefix of a label',
      set('fields.domain.labelPrefix', ''),
      'fields.domain.labelPrefix: must be a text that is not empty',
    ],
    [
      'a label with its prefix that is used twice',
      set('states.ready-for-agent.label', 'domain:slots'),
      'fields.domain.values.slots: the label "domain:slots" is already used by states.ready-for-agent',
    ],
    ...BAD_NAMES.flatMap(([kind, name]): readonly (typeof REFUSED)[number][] => [
      [`a state with a name that ${kind}`, named('states', name, closing), problemOfName('states', name)],
      [`a field with a name that ${kind}`, named('fields', name, field), problemOfName('fields', name)],
      [
        `a value with a name that ${kind}`,
        named('fields.type.values', name, one),
        problemOfName('fields.type.values', name),
      ],
    ]),
  ];

  it.each(REFUSED)('refuses %s', (_name, change, expected) => {
    // ARRANGE
    const broken = change;
    // ACT
    const problems = problemsOf(broken);
    // ASSERT
    expect(problems).toContain(expected);
  });
});

describe('edge cases', () => {
  it('lists every problem, not only the first', () => {
    // ARRANGE
    const expected = ['config: unknown key "colour"', 'waiting: there is no state "inbox"'];
    // ACT
    const problems = problemsOf((document) => ({ ...document, colour: 'red', waiting: 'inbox' }));
    // ASSERT
    expect(problems).toEqual(expected);
  });
});

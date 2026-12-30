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

  it('reads the columns of the list, rules, a next action and the names in a ticket file', () => {
    // ARRANGE
    const document = [
      set('list', ['type', 'domain']),
      set('fields.type.rules', ['A rule.']),
      set('fields.type.values.bug.next', 'Call the owner.'),
      set('ticketFile', { ...MAPPING, labels: 'tags', comments: 'notes' }),
    ].reduce<unknown>((each, change) => change(each as Record<string, unknown>), configDocument());
    // ACT
    const parsed = parseConfig(document);
    // ASSERT
    expect(parsed).toEqual({ kind: 'parsed', config: document });
  });

  it('reads a bar for a part', () => {
    // ARRANGE
    const document = set('parts.labels.bar', { score: 'labels', keeps: { of: 40, least: 40 } })(configDocument());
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

const MAPPING = { id: 'ref', title: 'subject', body: 'text' };

describe('failure cases', () => {
  it.each([
    ['an empty list of columns', set('list', []), 'list: must not be empty'],
    ['a column that is no field', set('list', ['type', 'colour']), 'list[1]: there is no field "colour"'],
    ['a column twice', set('list', ['type', 'type']), 'list[1]: the field "type" is already in the list'],
    ['rules that are no list', set('fields.type.rules', 'one rule'), 'fields.type.rules: must be a list'],
    ['an empty rule', set('fields.type.rules', ['']), 'fields.type.rules[0]: must be a text that is not empty'],
    [
      'an empty next action',
      set('fields.type.values.bug.next', ' '),
      'fields.type.values.bug.next: must be a text that is not empty',
    ],
    [
      'a mapping without the body',
      set('ticketFile', { id: 'ref', title: 'subject' }),
      'ticketFile.body: must be a text that is not empty',
    ],
    [
      'a mapping of a value that no ticket has',
      set('ticketFile', { ...MAPPING, priority: 'p' }),
      'ticketFile: unknown key "priority"',
    ],
  ])('refuses %s', (_name, change, expected) => {
    // ARRANGE
    const broken = change;
    // ACT
    const problems = problemsOf(broken);
    // ASSERT
    expect(problems).toContain(expected);
  });

  const one = { meaning: 'm', example: 'e' };
  const closing = { meaning: 'm', closeAs: 'completed', transitions: [] };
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
      'a transition to a state that does not exist',
      set('states.needs-triage.transitions', [{ to: 'shipped', by: 'human' }]),
      'states.needs-triage.transitions[0].to: there is no state "shipped"',
    ],
    [
      'somebody who makes a transition and is neither triage nor human',
      set('states.needs-triage.transitions', [{ to: 'done', by: 'anyone' }]),
      'states.needs-triage.transitions[0].by: must be one of "triage", "human"',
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
    [
      'a value with a comma, which gh would read as two labels',
      set('fields.type.values', { 'bug,wontfix': one }),
      'fields.type.values.bug,wontfix: the label "bug,wontfix" holds a comma or a quote, which gh reads as syntax',
    ],
    [
      'a prefix with a comma',
      set('fields.domain.labelPrefix', 'wontfix,'),
      'fields.domain.values.slots: the label "wontfix,slots" holds a comma or a quote, which gh reads as syntax',
    ],
    [
      'a state label with a quote',
      set('states.ready-for-agent.label', '"bug"'),
      'states.ready-for-agent: the label "\\"bug\\"" holds a comma or a quote, which gh reads as syntax',
    ],
    ['a way to choose that is unknown', set('fields.type.choose', 'two'), CHOOSE],
    ['a tracker kind without an adapter', set('tracker.kind', 'gitlab'), 'tracker.kind: must be one of "github"'],
    [
      'a repository that is not owner/name',
      set('tracker.repository', '--web'),
      'tracker.repository: must be owner/name',
    ],
    ['a write right that is no boolean', set('writes.close', 'no'), 'writes.close: must be true or false'],
    ['a missing write right', set('writes.description', undefined), 'writes.description: must be true or false'],
    ['an empty meaning', set('fields.type.meaning', ' '), 'fields.type.meaning: must be a text that is not empty'],
    ['no field at all', set('fields', {}), 'fields: must not be empty'],
    ['no parts', set('parts', undefined), 'parts: must be a map'],
    ['a step that is neither 1 nor 2', set('parts.labels.step', 3), 'parts.labels.step: must be 1 or 2'],
    ['an unknown key of a part', set('parts.labels.owner', 'me'), 'parts.labels: unknown key "owner"'],
    [
      'a part with a field that does not exist',
      set('parts.concern.fields', ['concern', 'priority']),
      'parts.concern.fields[1]: there is no field "priority"',
    ],
    [
      'a part with a transition to a state that does not exist',
      set('parts.closing.transitions', ['shipped']),
      'parts.closing.transitions[0]: there is no state "shipped"',
    ],
    [
      'a part after a part that does not exist',
      set('parts.ready.after', ['sorting']),
      'parts.ready.after[0]: there is no part "sorting"',
    ],
    ['a field in no part', set('parts.concern.fields', []), 'fields.concern: is in no part'],
    [
      'a field in two parts',
      set('parts.concern.fields', ['concern', 'type']),
      'parts.concern.fields[1]: the field "type" is already in parts.labels',
    ],
    [
      'a state in two parts',
      set('parts.ready.transitions', ['done']),
      'parts.ready.transitions[0]: the state "done" is already in parts.closing',
    ],
    ['step 2 without since', set('parts.labels.step', 2), 'parts.labels.since: step 2 needs since'],
    [
      'since on step 1',
      set('parts.labels.since', '2026-12-30T10:00:00Z'),
      'parts.labels.since: only step 2 takes since',
    ],
    [
      'a since that is no date and time',
      set('parts.labels', { fields: ['type', 'domain'], step: 2, since: '30.12.2026' }),
      'parts.labels.since: must be an ISO date and time with a time zone, such as 2026-12-30T10:00:00Z',
    ],
    [
      'a since of a day that does not exist',
      set('parts.labels', { fields: ['type', 'domain'], step: 2, since: '2026-02-30T10:00:00Z' }),
      'parts.labels.since: must be an ISO date and time with a time zone, such as 2026-12-30T10:00:00Z',
    ],
    [
      'a bar that names nothing that earns the step',
      set('parts.labels.bar', { keeps: { of: 40, least: 36 } }),
      'parts.labels.bar: needs "score" or "confirmed"',
    ],
    [
      'a bar that keeps more than it counts',
      set('parts.labels.bar', { score: 'labels', keeps: { of: 40, least: 41 } }),
      'parts.labels.bar.keeps.least: cannot be above "of"',
    ],
    [
      'a bar with a number that is not whole',
      set('parts.closing.bar', { confirmed: 2.5 }),
      'parts.closing.bar.confirmed: must be a whole number above 0',
    ],
    [
      'a bar with another score',
      set('parts.ready.bar', { score: 'tests' }),
      'parts.ready.bar.score: must be one of "labels", "checks"',
    ],
    [
      'the switch of ready while type and domains are on their first step',
      set('parts.ready', {
        transitions: ['ready-for-agent'],
        step: 2,
        since: '2026-12-30T10:00:00Z',
        after: ['labels'],
      }),
      'parts.ready.step: it cannot be 2 while parts.labels is on step 1',
    ],
    ['no state at all', set('states', {}), 'states: must not be empty'],
    [
      'two names of a ticket file for the same key',
      set('ticketFile', { ...MAPPING, body: 'subject' }),
      'ticketFile.body: the key "subject" is already used by ticketFile.title',
    ],
    [
      'a state in a ticket file, whose tickets all wait',
      set('ticketFile', { ...MAPPING, state: 'status' }),
      'ticketFile: unknown key "state"',
    ],
    ['a key named as an object key', set('toString', 1), 'config: unknown key "toString"'],
    [
      'a way to close that is unknown',
      set('states.done.closeAs', 'merged'),
      'states.done.closeAs: must be one of "completed", "not planned"',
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
  it('accepts a part on step 2 with its since, and a part after it on step 2', () => {
    // ARRANGE
    const since = '2026-12-30T10:00:00+01:00';
    const change: Change = (document) =>
      set('parts.ready', { transitions: ['ready-for-agent'], step: 2, since, after: ['labels'] })(
        set('parts.labels', { fields: ['type', 'domain'], step: 2, since })(document) as Record<string, unknown>,
      );
    // ACT
    const problems = problemsOf(change);
    // ASSERT
    expect(problems).toEqual([]);
  });

  it('lists every problem, not only the first', () => {
    // ARRANGE
    const expected = ['config: unknown key "colour"', 'waiting: there is no state "inbox"'];
    // ACT
    const problems = problemsOf((document) => ({ ...document, colour: 'red', waiting: 'inbox' }));
    // ASSERT
    expect(problems).toEqual(expected);
  });
});

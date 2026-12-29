import { describe, expect, it } from 'vitest';
import { parseConfig } from '../config/parse-config.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, goodAnswer, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { validateProposal } from './validate.pure.ts';

const config = configDocument() as TriageConfig;

type Answer = { fields: Record<string, unknown> } & Record<string, unknown>;

const choice = { value: 'bug', reason: 'because', quote: 'broken link' };

const validate = (change: (answer: Answer) => unknown) =>
  validateProposal(change(goodAnswer()), config, waitingTicket());

const withField = (name: string, choices: unknown) => (answer: Answer) => ({
  fields: { ...answer.fields, [name]: choices },
});

describe('success cases', () => {
  it('accepts one choice for each kind of field', () => {
    // ARRANGE
    const answer = goodAnswer();
    // ACT
    const actual = validateProposal(answer, config, waitingTicket());
    // ASSERT
    expect(parseConfig(configDocument()).kind).toBe('parsed');
    expect(actual).toEqual({ kind: 'accepted', proposal: answer });
  });

  it('accepts "none" where a field allows it, and an empty list where a value may apply', () => {
    // ARRANGE
    const none = { value: 'none', reason: 'no domain', quote: 'broken link' };
    const answer = { fields: { ...goodAnswer().fields, domain: [none], concern: [] } };
    // ACT
    const actual = validateProposal(answer, config, waitingTicket());
    // ASSERT
    expect(actual).toEqual({ kind: 'accepted', proposal: answer });
  });

  it.each([
    ['the title', 'accepts a broken link'],
    ['the body, with other white space', 'it passes, although the link'],
    ['the body, across a line break', 'markdown check`: it passes'],
    ['a comment', 'It also takes'],
  ])('finds a quote in %s', (_where, quote) => {
    // ARRANGE
    const change = withField('type', [{ ...choice, quote }]);
    // ACT
    const actual = validate(change);
    // ASSERT
    expect(actual.kind).toBe('accepted');
  });
});

describe('failure cases', () => {
  const REFUSED: readonly (readonly [string, (answer: Answer) => unknown, string])[] = [
    ['an answer that is no object', () => ['type'], 'answer: must be an object with the key "fields"'],
    ['a state', (a) => ({ ...a, state: 'done' }), 'answer: unknown key "state"'],
    ['an answer without fields', () => ({}), 'answer: must be an object with the key "fields"'],
    ['an unknown field', withField('priority', []), 'fields.priority: the config has no field "priority"'],
    [
      'a field named as an object key',
      (a) => ({ fields: { ...a.fields, toString: [] } }),
      'fields.toString: the config has no field "toString"',
    ],
    [
      'an unknown value',
      withField('type', [{ ...choice, value: 'chore' }]),
      'fields.type[0].value: the field has no value "chore"',
    ],
    [
      'a value named as an object key',
      withField('type', [{ ...choice, value: 'constructor' }]),
      'fields.type[0].value: the field has no value "constructor"',
    ],
    [
      'a missing field',
      (a) => ({ fields: { type: a.fields.type, domain: a.fields.domain } }),
      'fields.concern: missing',
    ],
    ['a field that is no list', withField('type', choice), 'fields.type: must be a list of choices'],
    [
      'two choices where one is wanted',
      withField('type', [choice, { ...choice, value: 'feature' }]),
      'fields.type: takes exactly one choice, not 2',
    ],
    ['no choice where one is wanted', withField('type', []), 'fields.type: takes exactly one choice, not 0'],
    [
      '"none" where one is wanted',
      withField('type', [{ ...choice, value: 'none' }]),
      'fields.type[0].value: the field has no value "none"',
    ],
    [
      'an empty list where "none" must be said',
      withField('domain', []),
      'fields.domain: takes at least one choice, or "none"',
    ],
    [
      '"none" beside a value',
      withField('domain', [
        { ...choice, value: 'none' },
        { ...choice, value: 'markdown' },
      ]),
      'fields.domain: "none" must be the only choice',
    ],
    [
      'the same value twice',
      withField('domain', [
        { ...choice, value: 'slots' },
        { ...choice, value: 'slots' },
      ]),
      'fields.domain: "slots" is chosen twice',
    ],
    [
      'a choice that is no object',
      withField('type', ['bug']),
      'fields.type[0]: must be an object with value, reason and quote',
    ],
    [
      'a choice with another key',
      withField('type', [{ ...choice, state: 'done' }]),
      'fields.type[0]: unknown key "state"',
    ],
    [
      'no reason',
      withField('type', [{ value: 'bug', quote: 'broken link' }]),
      'fields.type[0].reason: must be a text that is not empty',
    ],
    [
      'an empty reason',
      withField('type', [{ ...choice, reason: '  ' }]),
      'fields.type[0].reason: must be a text that is not empty',
    ],
    [
      'an empty quote',
      withField('type', [{ ...choice, quote: ' \n ' }]),
      'fields.type[0].quote: must be a text that is not empty',
    ],
    [
      'a quote that is not in the ticket',
      withField('type', [{ ...choice, quote: 'the server crashes' }]),
      'fields.type[0].quote: is not in the title, the body or a comment of the ticket',
    ],
    [
      'a quote that joins the title and the body',
      withField('type', [{ ...choice, quote: 'broken link Run' }]),
      'fields.type[0].quote: is not in the title, the body or a comment of the ticket',
    ],
  ];

  it.each(REFUSED)('refuses %s', (_name, change, expected) => {
    // ARRANGE
    const broken = change;
    // ACT
    const actual = validate(broken);
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems: expect.arrayContaining([expected]) });
  });
});

describe('edge cases', () => {
  it('lists every problem, not only the first', () => {
    // ARRANGE
    const problems = ['answer: unknown key "state"', 'fields.concern: missing'];
    // ACT
    const actual = validate((a) => ({ state: 'done', fields: { type: a.fields.type, domain: a.fields.domain } }));
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems });
  });
});

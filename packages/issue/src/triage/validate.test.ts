import { describe, expect, inject, it } from 'vitest';
import { parseConfig } from '../config/parse-config.pure.ts';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, goodAnswer, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { validateProposal } from './validate.pure.ts';

const config = configDocument() as TriageConfig;

type Answer = { fields: Record<string, unknown> } & Record<string, unknown>;

type Refused = readonly [string, (answer: Answer) => unknown, string];

const ONE_SECOND = Math.round(1000 * inject('timeoutScale'));

const TOO_SHORT = 'fields.type[0].quote: must have at least 8 characters, or be the whole title, body or comment';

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
    ['of 8 characters', {}, 'a broken'],
    ['of 8 characters with a line break', {}, '`:\nit pa'],
    ['that is the whole title', { title: 'hangs' }, 'hangs'],
    ['that is the whole body', { body: ' slow ' }, 'slow'],
    ['that is a whole comment', { comments: [{ author: 'a', writtenAt: '', text: 'no' }] }, 'no'],
  ])('accepts a quote %s', (_which, changes, quote) => {
    // ARRANGE
    const answer = {
      fields: { type: [{ ...choice, quote }], domain: [{ ...choice, value: 'none', quote }], concern: [] },
    };
    // ACT
    const actual = validateProposal(answer, config, waitingTicket(changes));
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
  const INVISIBLE: readonly (readonly [string, string])[] = [
    ['a zero-width space', '\u200b'],
    ['control characters', '\u0000 \u001b\u0085'],
    ['bidirectional marks', '\u202e\u2066'],
    ['a filler that shows nothing', '\u3164\ufe0f'],
    ['a blank braille pattern', '\u2800'],
    ['an annotation mark', '\ufff9'],
  ];
  const REFUSED: readonly Refused[] = [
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
    ...INVISIBLE.flatMap(([name, text]): readonly Refused[] => [
      [
        `a reason of ${name}`,
        withField('type', [{ ...choice, reason: text }]),
        'fields.type[0].reason: must be a text that is not empty',
      ],
      [
        `a quote of ${name}`,
        withField('type', [{ ...choice, quote: text }]),
        'fields.type[0].quote: must be a text that is not empty',
      ],
    ]),
    [
      'a reason that is no text',
      withField('type', [{ ...choice, reason: ['because'] }]),
      'fields.type[0].reason: must be a text that is not empty',
    ],
    ['a quote of 7 characters', withField('type', [{ ...choice, quote: 'a  broke' }]), TOO_SHORT],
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
  it('judges an answer with half a million different choices in under a second', { timeout: ONE_SECOND }, () => {
    // ARRANGE
    const choices = Array.from({ length: 500_000 }, (_, index) => ({ value: `v${index}` }));
    const problems = ['fields.type: 500000 choices are more than the field has values'];
    // ACT
    const actual = validate(withField('type', choices));
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems });
  });

  it.each([
    ['no character that nobody sees', `link${'\u200b'.repeat(8)}`],
    ['an emoji as one character', '\u{1f525}'.repeat(7)],
  ])('counts %s towards the length of a quote', (_what, quote) => {
    // ARRANGE
    const fields = { ...goodAnswer().fields, type: [{ ...choice, quote }] };
    // ACT
    const actual = validateProposal({ fields }, config, waitingTicket({ body: `${quote} ${waitingTicket().body}` }));
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems: [TOO_SHORT] });
  });

  it('does not say that "none" can stand alone where the field does not allow it', () => {
    // ARRANGE
    const none = { ...choice, value: 'none' };
    const problems = ['fields.concern[0].value: the field has no value "none"'];
    // ACT
    const actual = validate(withField('concern', [none, { ...choice, value: 'security' }]));
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems });
  });

  it('reports a missing field that has the name of an object key as missing', () => {
    // ARRANGE
    const { fields, ...rest } = configDocument();
    const odd = { ...rest, fields: { ...fields, toString: fields.type } } as unknown as TriageConfig;
    // ACT
    const actual = validateProposal(goodAnswer(), odd, waitingTicket());
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems: ['fields.toString: missing'] });
  });

  it('lists every problem, not only the first', () => {
    // ARRANGE
    const problems = ['answer: unknown key "state"', 'fields.concern: missing'];
    // ACT
    const actual = validate((a) => ({ state: 'done', fields: { type: a.fields.type, domain: a.fields.domain } }));
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', problems });
  });
});

import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { History } from '../record/field-evidence.types.ts';
import { planLabels, settableLabels } from './label-plan.pure.ts';
import type { Proposal } from './proposal.types.ts';

const choice = (value: string) => ({ value, reason: 'r', quote: 'q' });

const proposal = (type: string, domain: readonly string[], concern: readonly string[] = []): Proposal => ({
  fields: { type: [choice(type)], domain: domain.map(choice), concern: concern.map(choice) },
});

const configOn = (step: 1 | 2): TriageConfig => {
  const config = configDocument() as unknown as TriageConfig;
  return { ...config, parts: { ...config.parts, labels: { fields: ['type', 'domain'], step } } };
};

interface Before {
  readonly set?: readonly string[];
  readonly perhapsSet?: readonly string[];
}

const history = (
  labels: readonly string[],
  proposed: Proposal,
  { set = [], perhapsSet = [] }: Before = {},
): History => ({
  config: configOn(2),
  ticket: waitingTicket({ labels: ['needs-triage', ...labels] }),
  set: [
    { at: 1, labels: set, certain: true },
    { at: 1, labels: perhapsSet, certain: false },
  ],
  earlier: [],
  movedByTriage: false,
  current: { at: 2, proposal: proposed },
});

const plan = (labels: readonly string[], proposed = proposal('bug', ['markdown']), before: Before = {}) =>
  planLabels(history(labels, proposed, before));

const stateOf = (result: ReturnType<typeof planLabels>, field: string) =>
  result.fields.find((each) => each.field === field)?.state;

describe('success cases', () => {
  it('adds the labels of the fields whose part is on step 2, with the prefix', () => {
    // ARRANGE
    const expected = ['bug', 'domain:markdown'];
    // ACT
    const actual = plan(['needs-triage'], proposal('bug', ['markdown'], ['security']));
    // ASSERT
    expect(actual.add).toEqual(expected);
    expect(stateOf(actual, 'concern')).toBe('shown');
  });

  it('adds nothing on step 1', () => {
    // ARRANGE
    const config = configOn(1);
    // ACT
    const actual = planLabels({ ...history([], proposal('bug', ['markdown'])), config });
    // ASSERT
    expect([actual.add, stateOf(actual, 'type')]).toEqual([[], 'shown']);
  });

  it('says that a label is there when the ticket already carries it, in any case', () => {
    // ARRANGE
    const labels = ['Bug', 'Domain:Markdown'];
    // ACT
    const actual = plan(labels);
    // ASSERT
    expect([actual.add, stateOf(actual, 'type'), stateOf(actual, 'domain')]).toEqual([[], 'present', 'present']);
  });
});

describe('failure cases', () => {
  it('keeps a different label of the same field as the word of the Maintainer', () => {
    // ARRANGE
    const labels = ['feature'];
    // ACT
    const actual = plan(labels);
    // ASSERT
    expect(actual.add).toEqual(['domain:markdown']);
    expect(actual.fields[0]).toEqual({ field: 'type', proposed: ['bug'], kept: ['feature'], state: 'overruled' });
  });

  it('does not set a label again that the Maintainer removed', () => {
    // ARRANGE
    const before = { set: ['bug'] };
    // ACT
    const actual = plan([], proposal('bug', ['markdown']), before);
    // ASSERT
    expect([actual.add, stateOf(actual, 'type')]).toEqual([['domain:markdown'], 'overruled']);
  });

  it('adds no domain beside a domain that the ticket already has', () => {
    // ARRANGE
    const labels = ['domain:slots'];
    // ACT
    const actual = plan(labels, proposal('bug', ['markdown', 'slots']));
    // ASSERT
    expect([actual.add, stateOf(actual, 'domain')]).toEqual([['bug'], 'overruled']);
  });
});

describe('edge cases', () => {
  it.each<readonly [string, { readonly labels: readonly string[]; readonly before: Before }, string]>([
    ['a label of an earlier run that differs', { labels: ['feature'], before: { set: ['feature'] } }, 'earlier'],
    [
      'a label that an earlier run perhaps set and that differs',
      { labels: ['feature'], before: { perhapsSet: ['feature'] } },
      'earlier',
    ],
    [
      'a label of an earlier run beside one of the Maintainer',
      { labels: ['Feature'], before: { set: ['bug'] } },
      'overruled',
    ],
    [
      'what the Maintainer chose instead of the label of triage',
      { labels: ['bug'], before: { set: ['feature'] } },
      'present',
    ],
    ['no label where triage perhaps set one', { labels: [], before: { perhapsSet: ['feature'] } }, 'unknown'],
    ['no label where triage set one', { labels: [], before: { set: ['feature'] } }, 'overruled'],
  ])('adds nothing to %s', (_name, { labels, before }, expected) => {
    // ARRANGE
    const proposed = proposal('bug', ['none']);
    // ACT
    const actual = plan(labels, proposed, before);
    // ASSERT
    expect([actual.add, stateOf(actual, 'type')]).toEqual([[], expected]);
  });

  it('lists the labels that triage could set, only of the parts on step 2', () => {
    // ARRANGE
    const configs = [configOn(1), configOn(2)];
    // ACT
    const actual = configs.map(settableLabels);
    // ASSERT
    expect(actual).toEqual([[], ['bug', 'feature', 'domain:markdown', 'domain:slots']]);
  });

  it('has no label for "none", and calls a label beside it overruling', () => {
    // ARRANGE
    const proposed = proposal('bug', ['none']);
    // ACT
    const empty = plan([], proposed);
    const labelled = plan(['domain:slots'], proposed);
    // ASSERT
    expect([empty.add, stateOf(empty, 'domain'), stateOf(labelled, 'domain')]).toEqual([['bug'], 'none', 'overruled']);
  });
});

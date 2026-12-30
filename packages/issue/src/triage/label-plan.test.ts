import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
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

const plan = (labels: readonly string[], proposed = proposal('bug', ['markdown']), step: 1 | 2 = 2) =>
  planLabels(configOn(step), waitingTicket({ labels: ['needs-triage', ...labels] }), proposed);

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
    const labels: readonly string[] = [];
    // ACT
    const actual = plan(labels, proposal('bug', ['markdown']), 1);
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
  it('keeps a different label of the same field and adds none beside it', () => {
    // ARRANGE
    const labels = ['feature'];
    // ACT
    const actual = plan(labels);
    // ASSERT
    expect(actual.add).toEqual(['domain:markdown']);
    expect(actual.fields[0]).toEqual({ field: 'type', proposed: ['bug'], kept: ['feature'], state: 'kept' });
  });

  it('adds no domain beside a domain that the ticket already has', () => {
    // ARRANGE
    const labels = ['domain:slots'];
    // ACT
    const actual = plan(labels, proposal('bug', ['markdown', 'slots']));
    // ASSERT
    expect([actual.add, stateOf(actual, 'domain')]).toEqual([['bug'], 'kept']);
  });
});

describe('edge cases', () => {
  it('lists the labels that triage could set, only of the parts on step 2', () => {
    // ARRANGE
    const configs = [configOn(1), configOn(2)];
    // ACT
    const actual = configs.map(settableLabels);
    // ASSERT
    expect(actual).toEqual([[], ['bug', 'feature', 'domain:markdown', 'domain:slots']]);
  });

  it('has no label for "none", and keeps a label beside it', () => {
    // ARRANGE
    const proposed = proposal('bug', ['none']);
    // ACT
    const empty = plan([], proposed);
    const labelled = plan(['domain:slots'], proposed);
    // ASSERT
    expect([empty.add, stateOf(empty, 'domain'), stateOf(labelled, 'domain')]).toEqual([['bug'], 'none', 'kept']);
  });
});

import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { planLabels } from './label-plan.pure.ts';
import type { Proposal } from './proposal.types.ts';

const choice = (value: string) => ({ value, reason: 'r', quote: 'q' });

const proposal = (type: string, domain: readonly string[], concern: readonly string[] = []): Proposal => ({
  fields: { type: [choice(type)], domain: domain.map(choice), concern: concern.map(choice) },
});

const configOn = (step: 1 | 2): TriageConfig => {
  const config = configDocument() as unknown as TriageConfig;
  return { ...config, parts: { ...config.parts, labels: { fields: ['type', 'domain'], step } } };
};

const plan = (labels: readonly string[], proposed = proposal('bug', ['markdown']), setBefore: string[] = []) =>
  planLabels(configOn(2), { proposal: proposed, labels, setBefore });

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
    const actual = planLabels(config, { proposal: proposal('bug', ['markdown']), labels: [], setBefore: [] });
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
    const setBefore = ['bug'];
    // ACT
    const actual = plan([], proposal('bug', ['markdown']), setBefore);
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

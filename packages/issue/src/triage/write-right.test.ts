import { describe, expect, it } from 'vitest';
import type { PartStep, TriageConfig } from '../config/config.types.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import type { WriteTarget } from './write.types.ts';
import { triageMay } from './write-right.pure.ts';

const LABELS: WriteTarget = { kind: 'labels' };
const CLOSE: WriteTarget = { kind: 'move', to: 'done' };
const READY: WriteTarget = { kind: 'move', to: 'ready-for-agent' };

interface Row {
  readonly target: WriteTarget;
  readonly step: PartStep;
  readonly writes: Partial<TriageConfig['writes']>;
  readonly may: 'write' | 'show';
}

const rows: readonly Row[] = [
  { target: LABELS, step: 2, writes: {}, may: 'write' },
  { target: LABELS, step: 1, writes: {}, may: 'show' },
  { target: LABELS, step: 2, writes: { labels: false }, may: 'show' },
  { target: LABELS, step: 2, writes: { comment: false, close: false }, may: 'write' },
  { target: CLOSE, step: 2, writes: {}, may: 'write' },
  { target: CLOSE, step: 1, writes: {}, may: 'show' },
  { target: CLOSE, step: 2, writes: { close: false }, may: 'show' },
  { target: CLOSE, step: 2, writes: { labels: false }, may: 'write' },
  { target: READY, step: 2, writes: {}, may: 'show' },
  { target: READY, step: 1, writes: {}, may: 'show' },
];

const mayWith = ({ target, step, writes }: Row) => {
  const document = configDocument() as unknown as TriageConfig;
  return triageMay({ ...document, writes: { ...document.writes, ...writes } }, { step }, target);
};

describe('success cases', () => {
  it.each(rows.filter((row) => row.may === 'write'))('writes $target.kind on step $step with $writes', (row) => {
    // ARRANGE
    const expected = row.may;
    // ACT
    const actual = mayWith(row);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('makes a move that the config gives to triage and writes its labels', () => {
    // ARRANGE
    const config = configDocument() as unknown as TriageConfig;
    const waiting = {
      ...config.states['needs-triage'],
      transitions: [{ to: 'ready-for-agent', by: 'triage' as const }],
    };
    const given = { ...config, states: { ...config.states, 'needs-triage': { ...waiting, meaning: 'm' } } };
    // ACT
    const actual = triageMay(given, { step: 2 }, READY);
    // ASSERT
    expect(actual).toBe('write');
  });
});

describe('failure cases', () => {
  it.each(rows.filter((row) => row.may === 'show'))('only shows $target on step $step with $writes', (row) => {
    // ARRANGE
    const expected = row.may;
    // ACT
    const actual = mayWith(row);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('only shows a move to a state that the waiting state has no transition to', () => {
    // ARRANGE
    const target: WriteTarget = { kind: 'move', to: 'needs-triage' };
    // ACT
    const actual = mayWith({ target, step: 2, writes: {}, may: 'show' });
    // ASSERT
    expect(actual).toBe('show');
  });
});

import { LEDGER } from '../fixtures/triage-world.impure.ts';
import { describe, expect, it } from 'vitest';
import { configThatWrites, lines, score } from './testing/score-world.impure.ts';
import type { World } from './testing/score-world.types.ts';

const M1 = ['--model', 'm1'];

function configWith(bar: object) {
  const config = configThatWrites() as { readonly parts: Readonly<Record<string, object>> };
  return { ...config, parts: { ...config.parts, labels: { ...config.parts.labels, bar } } } as World['config'];
}

const scored = (bar: object, changes: World = {}) => score({ config: configWith(bar), argv: M1, ...changes });

describe('success cases', () => {
  it('writes down that a part met its bar, and says it', async () => {
    // ARRANGE
    const bar = { score: 'labels' };
    // ACT
    const actual = await scored(bar);
    // ASSERT
    expect(actual.standings).toMatchObject([{ kind: 'earned', part: 'labels', version: { model: 'm1' } }]);
    expect(lines(actual.err)).toContain(
      `issue score: labels met its bar, written down on ${actual.standings[0]?.at}; a since after that switches it on`,
    );
  });
});

describe('failure cases', () => {
  it('writes nothing down when the score misses its bar', async () => {
    // ARRANGE
    const bar = { score: 'labels' };
    // ACT
    const actual = await scored(bar, { picks: {} });
    // ASSERT
    expect(actual.standings).toEqual([]);
  });

  it('writes down that a part which is switched on fell back, and says why', async () => {
    // ARRANGE
    const bar = { score: 'labels' };
    const [earned] = (await scored(bar)).standings;
    const files = { [`${LEDGER}/one.json`]: JSON.stringify({ ...earned, at: '2026-12-29T00:00:00Z' }) };
    // ACT
    const actual = await scored(bar, { picks: {}, files });
    // ASSERT
    expect(actual.standings.map(({ kind }) => kind).toSorted()).toEqual(['earned', 'fallen']);
    expect(actual.err).toMatch(
      /issue score: labels fell back, written down on \S+: the newest label score .* missed its bar/,
    );
  });

  it('keeps its exit code when the standing cannot be written down, and says so', async () => {
    // ARRANGE
    const beforeWrite = (path: string) => {
      if (path.startsWith(LEDGER)) throw new Error('no space left');
    };
    // ACT
    const actual = await scored({ score: 'labels' }, { beforeWrite });
    // ASSERT
    expect([actual.code, actual.standings]).toEqual([0, []]);
    expect(actual.err).toContain('issue score: labels: its bar is met, which cannot be written down: no space left');
    expect(actual.err).not.toContain('written down on');
  });
});

describe('edge cases', () => {
  it('writes nothing down for a bar that needs confirmed tickets too', async () => {
    // ARRANGE
    const bar = { score: 'labels', confirmed: 2 };
    // ACT
    const actual = await scored(bar);
    // ASSERT
    expect([actual.code, actual.standings]).toEqual([0, []]);
  });

  it('writes nothing down for a model that has no full name', async () => {
    // ARRANGE
    const bar = { score: 'labels' };
    // ACT
    const actual = await scored(bar, { argv: ['--model', 'sonnet'] });
    // ASSERT
    expect([actual.code, actual.standings]).toEqual([1, []]);
  });
});

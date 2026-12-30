import { LEDGER } from '../fixtures/triage-world.impure.ts';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { LedgerEntry } from '../standing/ledger.types.ts';
import { replayConfig } from './testing/replay-set.pure.ts';
import { afterReplay, replay } from './testing/replay-world.impure.ts';
import type { ReplayWorld } from './testing/replay-world.types.ts';

const RUN = ['--clones', '/clones', '--model', 'm1'];

const configWith = (changes: object = {}, bar: object = { score: 'checks' }) => {
  const config = replayConfig();
  const ready = { moves: ['ready-for-agent'], step: 2, since: '2026-12-30T00:00:00Z', bar };
  return { ...config, parts: { ...config.parts, ready }, ...changes };
};

const scored = (changes: ReplayWorld = {}) => replay({ config: configWith(), ...changes });

const neverRight = () => ({ exitCode: 20 });

const { type } = replayConfig().fields;

const otherFields = { ...replayConfig().fields, type: { ...type, meaning: 'another meaning' } };

const asFile = (entry: LedgerEntry | undefined, at: string) => ({
  [`${LEDGER}/one.json` as AbsolutePath]: JSON.stringify({ ...entry, at }),
});

describe('success cases', () => {
  it('writes down that a part met the bars of the check score, and says it', async () => {
    // ARRANGE
    const world = {};
    // ACT
    const actual = await scored(world);
    // ASSERT
    expect(actual.standings).toMatchObject([{ kind: 'earned', part: 'ready', version: { model: 'm1' } }]);
    expect(actual.err).toContain(`issue score: ready met its bar, written down on ${actual.standings[0]?.at}`);
  });
});

describe('failure cases', () => {
  it.each<[string, ReplayWorld]>([
    ['--bugs', { argv: [...RUN, '--bugs'] }],
    ['--only', { argv: [...RUN, '--only', 'case-01'] }],
    ['a stand-in', { traits: { standIn: true } }],
    ['a model without a full name', { argv: ['--clones', '/clones', '--model', 'opus'] }],
    ['a check that is wrong', { run: neverRight }],
    ['a run that is not graded', { blind: () => true }],
    ['a bar that needs confirmed tickets too', { config: configWith({}, { score: 'checks', confirmed: 2 }) }],
  ])('writes nothing down with %s', async (_name, world) => {
    // ARRANGE
    const nothing: readonly LedgerEntry[] = [];
    // ACT
    const actual = await scored(world);
    // ASSERT
    expect(actual.stored).toHaveLength(2);
    expect(actual.standings).toEqual(nothing);
  });

  it('writes down that a part which is switched on fell back, and says why', async () => {
    // ARRANGE
    const [earned] = (await scored()).standings;
    // ACT
    const actual = await scored({ run: neverRight, files: asFile(earned, '2026-12-29T00:00:00Z') });
    // ASSERT
    expect(actual.standings.map(({ kind }) => kind).toSorted()).toEqual(['earned', 'fallen']);
    expect(actual.err).toMatch(/ready fell back, written down on \S+: the newest check score .* missed its bar/);
  });

  it.each([
    ['the documents that hold decisions', { decisions: ['docs/other/**'] }],
    ['the meaning of a field', { fields: otherFields }],
  ])('writes nothing down for a stored result after a change of %s', async (_name, changes) => {
    // ARRANGE
    const first = await replay({ config: configWith({}, { score: 'checks', confirmed: 2 }) });
    // ACT
    const actual = await afterReplay(first, '--rescore', { config: configWith(changes) });
    // ASSERT
    expect([actual.stored.length, actual.standings]).toEqual([2, []]);
  });
});

describe('edge cases', () => {
  it('writes it down when a stored result is scored again', async () => {
    // ARRANGE
    const first = await replay({ config: configWith({}, { score: 'checks', confirmed: 2 }) });
    // ACT
    const actual = await afterReplay(first, '--rescore', { config: configWith() });
    // ASSERT
    expect(actual.standings).toMatchObject([{ kind: 'earned', part: 'ready' }]);
  });
});

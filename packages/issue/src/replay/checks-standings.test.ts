import { LEDGER, RECORDS, SCORES } from '../fixtures/triage-world.impure.ts';
import type { AbsolutePath, AgentTask } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { LedgerEntry } from '../standing/ledger.types.ts';
import { BUG_AFTER, evidenceOf, replayConfig } from './testing/replay-set.pure.ts';
import { afterReplay, replay } from './testing/replay-world.impure.ts';
import type { ReplayWorld } from './testing/replay-world.types.ts';

const RUN = ['--clones', '/clones', '--model', 'm1'];

const configWith = (changes: object = {}, bar: object = { score: 'checks' }) => {
  const config = replayConfig();
  const ready = { transitions: ['ready-for-agent'], step: 2, since: '2026-12-30T00:00:00Z', bar };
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

async function earnedAndMissedUnseen() {
  const [earned] = (await scored()).standings;
  const missed = await replay({ run: neverRight, config: configWith({}, { score: 'checks', confirmed: 2 }) });
  const later = { ...(JSON.parse(missed.textOf('.json')) as object), at: '2026-12-29T12:00:00.000Z' };
  return {
    ...asFile(earned, '2026-12-29T00:00:00Z'),
    [`${SCORES}/checks-missed.json`]: JSON.stringify(later),
  };
}

const timesOf = (entries: readonly LedgerEntry[]) =>
  Object.fromEntries(entries.map(({ kind, at }) => [kind, Date.parse(at)]));

const failingOnce = (task: AgentTask) =>
  task.place.kind === 'isolated' && task.place.commit === BUG_AFTER ? { exitCode: 1, stderr: 'no quota' } : undefined;

describe('edge cases', () => {
  it('writes a fall that no run saw down before the first agent starts, so that the new score counts', async () => {
    // ARRANGE
    const files = await earnedAndMissedUnseen();
    const seen: string[] = [];
    const evidence = () => (seen.push('agent'), evidenceOf());
    const beforeWrite = (path: string) => {
      if (path.includes('-fallen-')) seen.push('fallen');
    };
    // ACT
    const actual = await scored({ files, evidence, beforeWrite });
    // ASSERT
    const [old, ...entries] = actual.standings.toSorted((left, right) => Date.parse(left.at) - Date.parse(right.at));
    expect([old, ...entries].map((entry) => entry?.kind)).toEqual(['earned', 'fallen', 'earned']);
    expect(seen.slice(0, 2)).toEqual(['fallen', 'agent']);
    expect(timesOf(entries).fallen).toBeLessThan(timesOf(entries).earned ?? 0);
  });

  it.each([
    ['a new run', undefined],
    ['--continue', '--continue'],
  ] as const)('starts no agent with %s while nobody can tell whether the part fell back', async (_name, option) => {
    // ARRANGE
    const first = await scored({ failing: failingOnce });
    const [earned] = (await scored()).standings;
    const files = { ...asFile(earned, '2026-12-29T00:00:00Z'), [`${RECORDS}/one.json`]: '{' };
    // ACT
    const actual =
      option === undefined
        ? await scored({ files })
        : await afterReplay(first, option, { files, config: configWith() });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain(
      'no agent starts, because nobody can tell whether ready fell back: /data/issue/octocat--tools/decisions/one.json',
    );
  });

  it('starts no agent with --continue for a result that started before the part fell back', async () => {
    // ARRANGE
    const first = await scored({ failing: failingOnce });
    const { why: _why, ...fallen } = { why: '', ...(await scored()).standings[0] } as LedgerEntry & { why: string };
    const entry = {
      ...fallen,
      kind: 'fallen',
      why: 'w',
      at: '2026-12-30T11:00:00Z',
      bar: undefined,
      setHash: undefined,
      proof: undefined,
    };
    const files = { [`${LEDGER}/one.json`]: JSON.stringify(entry) };
    // ACT
    const actual = await afterReplay(first, '--continue', { files, config: configWith() });
    // ASSERT
    expect([actual.code, actual.tasks]).toEqual([2, []]);
    expect(actual.err).toContain(
      'cannot continue: ready fell back on 2026-12-30T11:00:00Z, after this result was started',
    );
  });

  it.each([
    ['--bugs', ['--bugs']],
    ['--only', ['--only', 'case-01']],
  ])('looks for no fall before a run with %s, which meets no bar', async (_name, only) => {
    // ARRANGE
    const [earned] = (await scored()).standings;
    const files = { ...asFile(earned, '2026-12-29T00:00:00Z'), [`${RECORDS}/one.json`]: '{' };
    // ACT
    const actual = await scored({ files, argv: [...RUN, ...only] });
    // ASSERT
    expect(actual.tasks).toHaveLength(4);
  });

  it.each([
    ['only some cases', { argv: [...RUN, '--only', 'case-01'], failing: failingOnce }],
    ['nothing left but scripts to grade', { blind: () => true }],
  ] satisfies [string, ReplayWorld][])(
    'looks for no fall before it continues a result with %s',
    async (_name, world) => {
      // ARRANGE
      const first = await scored(world);
      const [earned] = (await scored()).standings;
      const files = { ...asFile(earned, '2026-12-29T00:00:00Z'), [`${RECORDS}/one.json`]: '{' };
      // ACT
      const actual = await afterReplay(first, '--continue', { files, config: configWith() });
      // ASSERT
      expect(actual.err).not.toContain('no agent starts');
      expect(actual.code).not.toBe(2);
    },
  );

  it('writes it down when a stored result is scored again', async () => {
    // ARRANGE
    const first = await replay({ config: configWith({}, { score: 'checks', confirmed: 2 }) });
    // ACT
    const actual = await afterReplay(first, '--rescore', { config: configWith() });
    // ASSERT
    expect(actual.standings).toMatchObject([{ kind: 'earned', part: 'ready' }]);
  });
});

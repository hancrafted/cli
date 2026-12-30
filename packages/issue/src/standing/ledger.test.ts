import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { day, earnedAt, fallenAt } from '../fixtures/ledger-fixtures.pure.ts';
import { ledgerOf } from './ledger.impure.ts';

const FOLDER = '/data/issue/octocat--tools/standings';

const BAR = { score: 'labels' as const };

const PROOF = { from: day(2), score: { at: day(2), progress: 'type 1 of 1' }, tickets: ['3', '2'] };

const earned = earnedAt(day(3), BAR, { proof: PROOF });

function given(files: Readonly<Record<string, string>> = {}) {
  const ports = memoryPorts({
    files: Object.fromEntries(Object.entries(files).map(([name, text]) => [`${FOLDER}/${name}`, text])),
  });
  return { ports, ledger: ledgerOf(ports, 'octocat/tools') };
}

const filesIn = ({ ports }: ReturnType<typeof given>): readonly string[] =>
  (ports.fs.list(FOLDER as AbsolutePath) ?? []).map(({ name }) => name);

describe('success cases', () => {
  it('gives back each entry as it was written, one file for each', () => {
    // ARRANGE
    const subject = given();
    // ACT
    for (const entry of [earned, fallenAt(day(4))]) subject.ledger.write(entry);
    // ASSERT
    expect(subject.ledger.read()).toEqual({ entries: [earned, fallenAt(day(4))], unreadable: [] });
    expect(filesIn(subject)).toEqual([
      expect.stringMatching(/^2026-12-03T00-00-00\.000Z-earned-.+\.json$/),
      expect.stringMatching(/^2026-12-04T00-00-00\.000Z-fallen-.+\.json$/),
    ]);
  });

  it('keeps both entries that two processes write in the same moment', () => {
    // ARRANGE
    const subject = given();
    const other = ledgerOf(subject.ports, 'octocat/tools');
    // ACT
    subject.ledger.write(earned);
    other.write(earned);
    // ASSERT
    expect(subject.ledger.read().entries).toEqual([earned, earned]);
  });
});

describe('failure cases', () => {
  it.each([
    ['half an entry', '{"kind":"earned","part":"clo', 'is not valid JSON'],
    ['an entry of another kind', JSON.stringify({ ...earned, kind: 'lifted' }), 'kind'],
    ['an entry without its proof', JSON.stringify({ ...earned, proof: undefined }), 'proof'],
    ['a fall without a reason', JSON.stringify({ ...fallenAt(day(4)), why: undefined }), 'why'],
    ['an entry whose time is no time', JSON.stringify({ ...earned, at: 'yesterday' }), 'at'],
  ])('names the file that holds %s, and reads the others', (_name, text, problem) => {
    // ARRANGE
    const { ledger } = given({ 'a.json': JSON.stringify(earned), 'b.json': text });
    // ACT
    const actual = ledger.read();
    // ASSERT
    expect(actual).toEqual({
      entries: [earned],
      unreadable: [{ file: `${FOLDER}/b.json`, problem: expect.stringContaining(problem) as string }],
    });
  });

  it('says that an entry was not saved when its file does not get its name', () => {
    // ARRANGE
    const { ports } = given();
    const ledger = ledgerOf({ ...ports, fs: { ...ports.fs, rename: () => 'missing' } }, 'octocat/tools');
    // ACT
    const write = () => ledger.write(earned);
    // ASSERT
    expect(write).toThrow('cannot save');
    expect(ledger.read()).toEqual({ entries: [], unreadable: [] });
  });
});

describe('edge cases', () => {
  it('reads a ledger that does not exist as one without entries', () => {
    // ARRANGE
    const { ledger } = given();
    // ACT
    const actual = ledger.read();
    // ASSERT
    expect(actual).toEqual({ entries: [], unreadable: [] });
  });

  it('passes over a file that a stopped run left half written', () => {
    // ARRANGE
    const { ledger } = given({ 'a.json.tmp': '{"kind"' });
    // ACT
    const actual = ledger.read();
    // ASSERT
    expect(actual).toEqual({ entries: [], unreadable: [] });
  });
});

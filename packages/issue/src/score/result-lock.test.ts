import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { resultLock } from './result-lock.impure.ts';

const FILE = '/data/result.json' as AbsolutePath;

const OWN = 7;

const OTHER = 9;

const held = (owner: string, number = 1) => ({ [`${FILE}.lock-${number}/owner.json`]: owner });

const ownerOf = (pid: number, startedAt: string | null = `start-${pid}`) => JSON.stringify({ pid, startedAt });

function world(seed: MemorySeed = {}) {
  const ports = memoryPorts({ pid: OWN, files: { [FILE]: '{}' }, ...seed });
  const locks = () =>
    (ports.fs.list('/data' as AbsolutePath) ?? []).map(({ name }) => name).filter((n) => n !== 'result.json');
  return { ports, locks };
}

const taking = (ports: ReturnType<typeof world>['ports']) => () => resultLock(ports).take(FILE);

describe('success cases', () => {
  it('holds a lock with the process number beside the result until it is released', () => {
    // ARRANGE
    const { ports, locks } = world();
    const lock = resultLock(ports);
    // ACT
    lock.take(FILE);
    const read = ports.fs.read(`${FILE}.lock-1/owner.json` as AbsolutePath);
    const during = locks();
    lock.release();
    // ASSERT
    expect(during).toEqual(['result.json.lock-1']);
    expect(JSON.parse(read.kind === 'text' ? read.text : '')).toMatchObject({ pid: OWN });
    expect(locks()).toEqual([]);
  });

  it.each([
    ['is gone', { isAlive: (pid: number) => pid === OWN }],
    ['was given to another program since', { isAlive: () => true, starts: { [OTHER]: 'later' } }],
  ])('takes over a lock whose process %s', (_what, seed) => {
    // ARRANGE
    const { ports, locks } = world({ ...seed, files: { [FILE]: '{}', ...held(ownerOf(OTHER)) } });
    // ACT
    resultLock(ports).take(FILE);
    // ASSERT
    expect(locks()).toEqual(['result.json.lock-2']);
  });
});

describe('failure cases', () => {
  it('refuses a result that a running process works on, and names the process', () => {
    // ARRANGE
    const starts = { [OTHER]: `start-${OTHER}` };
    const { ports, locks } = world({ isAlive: () => true, starts, files: { [FILE]: '{}', ...held(ownerOf(OTHER)) } });
    // ACT
    const actual = taking(ports);
    // ASSERT
    expect(actual).toThrow(`another command, the process ${OTHER}, works on ${FILE}`);
    expect(locks()).toEqual(['result.json.lock-1']);
  });

  it.each(['', '{}', 'no json'])('refuses a lock whose owner cannot be read: %j', (owner) => {
    // ARRANGE
    const { ports } = world({ files: { [FILE]: '{}', ...held(owner) } });
    // ACT
    const actual = taking(ports);
    // ASSERT
    expect(actual).toThrow(`when no command does, remove ${FILE}.lock-1`);
  });

  it('keeps what another command took between the look and the claim', () => {
    // ARRANGE
    const { ports, locks } = world({ files: { [FILE]: '{}', ...held(ownerOf(OTHER)) } });
    const rename: typeof ports.fs.rename = (from, to) => {
      ports.fs.makeDirectory(`${FILE}.lock-2` as AbsolutePath, false);
      ports.fs.write(`${FILE}.lock-2/owner.json` as AbsolutePath, ownerOf(OTHER));
      return ports.fs.rename(from, to);
    };
    // ACT
    const actual = taking({ ...ports, fs: { ...ports.fs, rename } });
    // ASSERT
    expect(actual).toThrow('another command has just started');
    expect(locks().toSorted()).toEqual(['result.json.lock-1', 'result.json.lock-2']);
  });

  it('gives its claim back when another command holds a later one', () => {
    // ARRANGE
    const { ports, locks } = world();
    const rename: typeof ports.fs.rename = (from, to) => {
      ports.fs.makeDirectory(`${FILE}.lock-2` as AbsolutePath, false);
      ports.fs.write(`${FILE}.lock-2/owner.json` as AbsolutePath, ownerOf(OTHER));
      return ports.fs.rename(from, to);
    };
    // ACT
    const actual = taking({ ...ports, fs: { ...ports.fs, rename } });
    // ASSERT
    expect(actual).toThrow('another command has just started');
    expect(locks()).toEqual(['result.json.lock-2']);
  });

  it('says that the result cannot be written when the lock cannot', () => {
    // ARRANGE
    const { ports } = world();
    const makeDirectory: typeof ports.fs.makeDirectory = () => {
      throw new Error('EACCES');
    };
    // ACT
    const actual = taking({ ...ports, fs: { ...ports.fs, makeDirectory } });
    // ASSERT
    expect(actual).toThrow(`cannot write the result ${FILE}: EACCES`);
  });
});

describe('edge cases', () => {
  it('locks one result for all its paths', () => {
    // ARRANGE
    const { ports, locks } = world();
    const other = '/links/result.json' as AbsolutePath;
    ports.fs.makeDirectory('/links' as AbsolutePath, false);
    ports.fs.link(FILE, other);
    // ACT
    resultLock(ports).take(other);
    // ASSERT
    expect(locks()).toEqual(['result.json.lock-1']);
  });

  it('releases nothing when it holds nothing', () => {
    // ARRANGE
    const { ports, locks } = world({ files: { [FILE]: '{}', ...held(ownerOf(OTHER)) } });
    // ACT
    resultLock(ports).release();
    // ASSERT
    expect(locks()).toEqual(['result.json.lock-1']);
  });
});

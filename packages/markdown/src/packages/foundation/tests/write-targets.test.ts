import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { readTarget } from '../read-target.ts';
import { writeTargets } from '../write-targets.ts';

const CHANGED = 'INDEXES__CHANGED';
const roots: string[] = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function treeWith(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'markdown-targets-'));
  roots.push(root);
  mkdirSync(join(root, 'docs'));
  mkdirSync(join(root, 'notes'));
  for (const [path, text] of Object.entries(files)) writeFileSync(join(root, path), text);
  return root;
}

function contentsOf(root: string): Record<string, string> {
  const paths = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((path) =>
    statSync(join(root, path)).isFile(),
  );
  return Object.fromEntries(paths.sort().map((path) => [path, readFileSync(join(root, path), 'utf8')]));
}

describe('success cases', () => {
  it('replaces one file and creates another, and leaves no temporary file', () => {
    // ARRANGE
    const root = treeWith({ 'docs/index.md': 'old' });
    const changes = [
      { path: 'docs/index.md', before: 'old', after: 'new' },
      { path: 'notes/index.md', before: undefined, after: 'made' },
    ];
    const expected = { 'docs/index.md': 'new', 'notes/index.md': 'made' };
    // ACT
    const outcome = writeTargets(root, changes);
    // ASSERT
    expect(outcome).toEqual({ written: ['docs/index.md', 'notes/index.md'], refused: [] });
    expect(contentsOf(root)).toEqual(expected);
  });

  it('keeps the permissions of the file it replaces', () => {
    // ARRANGE
    const root = treeWith({ 'docs/index.md': 'old' });
    const ownerOnly = 0o600;
    chmodSync(join(root, 'docs/index.md'), ownerOnly);
    // ACT
    writeTargets(root, [{ path: 'docs/index.md', before: 'old', after: 'new' }]);
    // ASSERT
    expect(statSync(join(root, 'docs/index.md')).mode & 0o777).toBe(ownerOnly);
  });
});

describe('failure cases', () => {
  it.each([
    { what: 'edited', before: 'as it was read', now: 'edited by hand' },
    { what: 'created', before: undefined, now: 'created by hand' },
  ])('writes no file at all when one was $what since it was read', ({ before, now }) => {
    // ARRANGE
    const files = { 'docs/index.md': 'old', 'notes/index.md': now };
    const root = treeWith(files);
    const changes = [
      { path: 'docs/index.md', before: 'old', after: 'new' },
      { path: 'notes/index.md', before, after: 'generated' },
    ];
    // ACT
    const outcome = writeTargets(root, changes);
    // ASSERT
    expect(outcome).toEqual({ written: [], refused: [{ path: 'notes/index.md', refusal: CHANGED }] });
    expect(contentsOf(root)).toEqual(files);
  });

  it('refuses a file that was deleted since it was read', () => {
    // ARRANGE
    const root = treeWith({});
    // ACT
    const outcome = writeTargets(root, [{ path: 'docs/index.md', before: 'old', after: 'new' }]);
    // ASSERT
    expect(outcome.refused).toEqual([{ path: 'docs/index.md', refusal: CHANGED }]);
    expect(contentsOf(root)).toEqual({});
  });

  it('refuses a target that became a symlink since it was read, even with the same text', () => {
    // ARRANGE
    const files = { 'notes/real.md': 'old' };
    const root = treeWith(files);
    symlinkSync('../notes/real.md', join(root, 'docs/index.md'));
    // ACT
    const outcome = writeTargets(root, [{ path: 'docs/index.md', before: 'old', after: 'new' }]);
    // ASSERT
    expect(outcome.refused).toEqual([{ path: 'docs/index.md', refusal: 'INDEXES__SYMLINK' }]);
    expect(contentsOf(root)).toEqual({ ...files, 'docs/index.md': 'old' });
  });

  it('puts no temporary file behind a folder that became a symlink since it was read', () => {
    // ARRANGE
    const root = treeWith({ 'notes/index.md': 'old' });
    const behind = join(root, 'notes');
    symlinkSync('notes', join(root, 'linked'));
    const untouched = new Date(0);
    utimesSync(behind, untouched, untouched);
    // ACT
    const outcome = writeTargets(root, [{ path: 'linked/index.md', before: 'old', after: 'new' }]);
    // ASSERT
    expect(outcome.refused).toEqual([{ path: 'linked', refusal: 'INDEXES__SYMLINK' }]);
    expect(statSync(behind).mtime).toEqual(untouched);
  });

  it('refuses a folder it cannot write to, and leaves the other files alone', () => {
    // ARRANGE
    const files = { 'docs/index.md': 'old', 'notes/index.md': 'old' };
    const root = treeWith(files);
    chmodSync(join(root, 'notes'), 0o555);
    const changes = Object.keys(files).map((path) => ({ path, before: 'old', after: 'new' }));
    // ACT
    const outcome = writeTargets(root, changes);
    chmodSync(join(root, 'notes'), 0o755);
    // ASSERT
    expect(outcome).toEqual({ written: [], refused: [{ path: 'notes/index.md', refusal: 'INDEXES__WRITE_FAILED' }] });
    expect(contentsOf(root)).toEqual(files);
  });
});

describe('edge cases', () => {
  it('writes nothing for no change', () => {
    // ARRANGE
    const root = treeWith({});
    // ACT
    const outcome = writeTargets(root, []);
    // ASSERT
    expect(outcome).toEqual({ written: [], refused: [] });
  });

  it('refuses bytes that are not UTF-8 rather than rewriting them', () => {
    // ARRANGE
    const root = treeWith({});
    writeFileSync(join(root, 'docs/index.md'), Buffer.from([0x61, 0xff]));
    // ACT
    const actual = readTarget(root, 'docs/index.md');
    // ASSERT
    expect(actual).toEqual({ kind: 'refused', path: 'docs/index.md', refusal: 'INDEXES__NOT_UTF8' });
  });
});

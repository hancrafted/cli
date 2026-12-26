import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { planIndexes } from '../plan-indexes.ts';

const SECTION = { directories: { 'docs/': null } };
const CURRENT = '<!-- indexes:start -->\n\n- [A](a.md)\n\n<!-- indexes:end -->\n';
const roots: string[] = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function docsWith(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'markdown-plan-'));
  roots.push(root);
  mkdirSync(join(root, 'docs'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(root, 'docs', name), text);
  return root;
}

describe('success cases', () => {
  it('says what a stale index should hold beside what it holds, and writes nothing', () => {
    // ARRANGE
    const files = { 'a.md': '---\ntitle: New title\n---\n', 'index.md': CURRENT };
    const root = docsWith(files);
    const after = CURRENT.replace('[A]', '[New title]');
    // ACT
    const actual = planIndexes(root, ['docs/a.md', 'docs/index.md'], SECTION);
    // ASSERT
    expect(actual).toEqual({ files: [{ path: 'docs/index.md', before: CURRENT, after }], refused: [] });
    expect(readdirSync(join(root, 'docs')).sort()).toEqual(Object.keys(files));
  });
});

describe('failure cases', () => {
  it('reports a missing folder instead of a file to write', () => {
    // ARRANGE
    const root = docsWith({});
    const cause = 'the folder gone/ does not exist';
    // ACT
    const actual = planIndexes(root, [], { directories: { 'gone/': null } });
    // ASSERT
    expect(actual).toEqual({ files: [], refused: [{ path: 'gone/index.md', cause }] });
  });
});

describe('edge cases', () => {
  it('tells a missing index from an empty one', () => {
    // ARRANGE
    const root = docsWith({});
    const after = '<!-- indexes:start -->\n\n<!-- indexes:end -->\n';
    // ACT
    const actual = planIndexes(root, [], SECTION);
    // ASSERT
    expect(actual.files).toEqual([{ path: 'docs/index.md', before: undefined, after }]);
  });
});

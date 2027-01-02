import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { AbsolutePath, NamedPlaces } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { createMarkdownCommand } from '../index.ts';
import { configsOnDisk } from './configs-on-disk.impure.ts';

const CONFIG = 'hancrafted.config.yaml';
const RULE = '  frontmatter:\n    rules:\n      - { ruleId: docs, folders: [docs/], intent: x }\n';
const INDEXED = '  indexes:\n    folders:\n      docs/:\n';
const roots: string[] = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function repositoryWith(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'markdown-check-indexes-'));
  roots.push(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

async function answer(root: string, argv: readonly string[], named: NamedPlaces = {}) {
  const written = { stdout: '', stderr: '' };
  const io = {
    out: (text: string) => void (written.stdout += text),
    err: (text: string) => void (written.stderr += text),
    readStdin: async () => '',
  };
  const code = await createMarkdownCommand(configsOnDisk(root, named.config)).run(argv, io, {
    cwd: root as AbsolutePath,
    root: root as AbsolutePath,
    named,
  });
  return { code, ...written };
}

function changeTimes(root: string): Readonly<Record<string, number>> {
  const paths = ['.', ...readdirSync(root, { recursive: true, encoding: 'utf8' })];
  return Object.fromEntries(paths.map((path) => [path, statSync(join(root, path)).mtimeMs]));
}

describe('success cases', () => {
  it('passes once the command that the finding names has run', async () => {
    // ARRANGE
    const root = repositoryWith({ 'my config.yaml': `markdown:\n${RULE}${INDEXED}`, 'corpus/docs/a.md': 'a\n' });
    const scope = { root: 'corpus', config: 'my config.yaml' };
    const said = [
      'hancrafted markdown check: docs/: its index.md is missing',
      "hancrafted markdown check: to update the lists, run: hancrafted markdown index --root corpus --config 'my config.yaml'",
      '',
    ].join('\n');
    // ACT
    const before = await answer(root, ['check'], scope);
    await answer(root, ['index'], scope);
    const after = await answer(root, ['check'], scope);
    // ASSERT
    expect({ code: before.code, stderr: before.stderr }).toEqual({ code: 'answeredNo', stderr: said });
    expect({ code: after.code, stderr: after.stderr }).toEqual({ code: 'succeeded', stderr: '' });
  });
});

describe('failure cases', () => {
  it('fails the folder of an --each run whose own index is missing, and names it', async () => {
    // ARRANGE
    const root = repositoryWith({
      [`skills/a/${CONFIG}`]: `markdown:\n${RULE}${INDEXED}`,
      'skills/a/docs/a.md': 'a\n',
      [`skills/b/${CONFIG}`]: `markdown:\n${RULE}`,
      'skills/b/docs/b.md': 'b\n',
    });
    const exits = [1, 0];
    const fix = `run: hancrafted markdown index --root skills/a --config skills/a/${CONFIG}\n`;
    // ACT
    const { code, stdout, stderr } = await answer(root, ['check', '--each', 'skills']);
    const { runs } = JSON.parse(stdout) as { runs: { exit: number }[] };
    // ASSERT
    expect(code).toBe('answeredNo');
    expect(runs.map((run) => run.exit)).toEqual(exits);
    expect(stderr).toContain('skills/a: hancrafted markdown check: docs/: its index.md is missing\n');
    expect(stderr).toContain(fix);
  });

  it('still says that an --each folder governs nothing when its index is missing too', async () => {
    // ARRANGE
    const root = repositoryWith({ [`skills/a/${CONFIG}`]: `markdown:\n${INDEXED}`, 'skills/a/docs/a.md': 'a\n' });
    const expected = { exit: 1, governsNothing: true };
    // ACT
    const { stdout } = await answer(root, ['check', '--each', 'skills']);
    // ASSERT
    expect((JSON.parse(stdout) as { runs: unknown[] }).runs[0]).toMatchObject(expected);
  });
});

describe('edge cases', () => {
  it('creates no file, not even a temporary one, for a missing and a stale index', async () => {
    // ARRANGE
    const root = repositoryWith({
      [CONFIG]: `markdown:\n${RULE}${INDEXED}      docs/old/:\n`,
      'docs/a.md': 'a\n',
      'docs/old/index.md': '<!-- indexes:start -->\n\n- [gone](gone.md)\n\n<!-- indexes:end -->\n',
    });
    for (const path of Object.keys(changeTimes(root))) utimesSync(join(root, path), 1, 1);
    const before = changeTimes(root);
    // ACT
    const { code } = await answer(root, ['check']);
    // ASSERT
    expect(code).toBe('answeredNo');
    expect(changeTimes(root)).toEqual(before);
  });
});

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { AbsolutePath, NamedPlaces } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { createMarkdownCommand } from '../index.ts';
import { configsOnDisk } from './configs-on-disk.impure.ts';

const CONFIG = 'hancrafted.config.yaml';
const INDEXED = [
  'markdown:',
  '  frontmatter:',
  '    rules:',
  '      - { ruleId: docs, folders: [docs/, docs/sub/], intent: x }',
  '  indexes:',
  '    folders:',
  '      docs/:',
  '      docs/sub/:',
  '',
].join('\n');
const roots: string[] = [];

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function repositoryWith(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'markdown-index-command-'));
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

function refusedIn(stdout: string): unknown {
  return (JSON.parse(stdout) as { result: { refused: unknown } }).result.refused;
}

describe('success cases', () => {
  it('writes under --root with the config named by --config', async () => {
    // ARRANGE
    const root = repositoryWith({ 'config.yaml': INDEXED, 'corpus/docs/sub/a.md': 'a\n' });
    const listed = '<!-- indexes:start -->\n\n- [a](a.md)\n\n<!-- indexes:end -->\n';
    // ACT
    const { code } = await answer(root, ['index'], { root: 'corpus', config: 'config.yaml' });
    // ASSERT
    expect(code).toBe('succeeded');
    expect(readFileSync(join(root, 'corpus/docs/sub/index.md'), 'utf8')).toBe(listed);
  });
});

describe('failure cases', () => {
  it('refuses an index that is a symlink and leaves the file behind it alone', async () => {
    // ARRANGE
    const kept = '<!-- indexes:start -->\n<!-- indexes:end -->\n';
    const root = repositoryWith({ [CONFIG]: INDEXED, 'real.md': kept, 'docs/sub/a.md': 'a\n' });
    symlinkSync('../real.md', join(root, 'docs/index.md'));
    // ACT
    const { code, stdout } = await answer(root, ['index']);
    // ASSERT
    expect({ code, refused: refusedIn(stdout) }).toEqual({
      code: 'answeredNo',
      refused: [{ path: 'docs/index.md', refusal: 'INDEXES__SYMLINK' }],
    });
    expect(readFileSync(join(root, 'real.md'), 'utf8')).toBe(kept);
    expect(existsSync(join(root, 'docs/sub/index.md'))).toBe(false);
  });

  it('refuses a folder on the way that is a symlink and creates nothing behind it', async () => {
    // ARRANGE
    const root = repositoryWith({ [CONFIG]: INDEXED, 'real/sub/a.md': 'a\n' });
    symlinkSync('real', join(root, 'docs'));
    const entriesBefore = readdirSync(join(root, 'real'), { recursive: true }).length;
    const said = [
      'hancrafted markdown index: docs: is a symlink, and an index is never written through one',
      'hancrafted markdown index: no file was written',
      '',
    ].join('\n');
    // ACT
    const { code, stdout, stderr } = await answer(root, ['index']);
    // ASSERT
    expect({ code, stderr }).toEqual({ code: 'answeredNo', stderr: said });
    expect(refusedIn(stdout)).toEqual([{ path: 'docs', refusal: 'INDEXES__SYMLINK' }]);
    expect(readdirSync(join(root, 'real'), { recursive: true })).toHaveLength(entriesBefore);
  });

  it.each([
    { what: 'an index', link: 'docs/index.md', behind: 'real.md' },
    { what: 'a named folder', link: 'docs/sub', behind: 'real' },
    { what: 'a folder above every named one', link: 'docs', behind: 'real' },
  ])('refuses $what that is a symlink out of the root, and names it', async ({ link, behind }) => {
    // ARRANGE
    const outside = repositoryWith({ 'real.md': 'kept\n', 'real/sub/a.md': 'a\n' });
    const root = repositoryWith({ [CONFIG]: INDEXED });
    mkdirSync(dirname(join(root, link)), { recursive: true });
    symlinkSync(join(outside, behind), join(root, link));
    const entriesBefore = readdirSync(outside, { recursive: true });
    // ACT
    const { code, stdout, stderr } = await answer(root, ['index']);
    // ASSERT
    expect({ code, refused: stdout && refusedIn(stdout) }).toEqual({
      code: 'answeredNo',
      refused: [{ path: link, refusal: 'INDEXES__SYMLINK' }],
    });
    expect(stderr).toContain(`${link}: is a symlink`);
    expect(readdirSync(outside, { recursive: true })).toEqual(entriesBefore);
  });

  it.each([
    { what: 'check on a target that leaves the root', link: 'docs/index.md', argv: ['check'] },
    { what: 'index on a link that is no target', link: 'other', argv: ['index'] },
    {
      what: 'index on a root that does not exist',
      link: 'other',
      argv: ['index', '--root', 'gone', '--config', CONFIG],
    },
  ])('keeps the usage error of $what', async ({ link, argv }) => {
    // ARRANGE
    const outside = repositoryWith({ 'a.md': 'a\n' });
    const root = repositoryWith({ [CONFIG]: INDEXED, 'docs/sub/a.md': 'a\n' });
    symlinkSync(outside, join(root, link));
    // ACT
    const { code, stdout, stderr } = await answer(root, argv);
    // ASSERT
    expect({ code, stdout }).toEqual({ code: 'invalidCall', stdout: '' });
    expect(stderr).toMatch(/^usage: hancrafted markdown/);
  });

  it.each([
    { argv: ['index', 'docs/'], reason: 'index takes no path: it writes every folder the config names' },
    { argv: ['index', '--each', 'docs'], reason: '--each runs check or audit, never index' },
    { argv: ['frontmatter', 'index'], reason: 'usage: hancrafted markdown' },
    { argv: ['index', '--batch'], reason: 'usage: hancrafted markdown' },
  ])('refuses $argv as a usage error and writes nothing', async ({ argv, reason }) => {
    // ARRANGE
    const root = repositoryWith({ [CONFIG]: INDEXED, 'docs/sub/a.md': 'a\n' });
    // ACT
    const { code, stdout, stderr } = await answer(root, argv);
    // ASSERT
    expect({ code, stdout }).toEqual({ code: 'invalidCall', stdout: '' });
    expect(stderr).toContain(reason);
    expect(existsSync(join(root, 'docs/sub/index.md'))).toBe(false);
  });
});

describe('edge cases', () => {
  it('answers a malformed indexes section as a rejected config, not as a refusal', async () => {
    // ARRANGE
    const root = repositoryWith({ [CONFIG]: 'markdown:\n  indexes:\n    folders:\n      docs:\n', 'docs/a.md': 'a\n' });
    const faults = [{ code: 'CONFIG_INVALID_VALUE', location: 'markdown.indexes.folders.docs' }];
    // ACT
    const { code, stdout } = await answer(root, ['index']);
    // ASSERT
    expect(code).toBe('invalidCall');
    expect(JSON.parse(stdout)).toMatchObject({ command: 'index', result: { error: 'CONFIG_REJECTED', faults } });
  });

  it('leaves the modules of a check unchanged when the config has an indexes section', async () => {
    // ARRANGE
    const root = repositoryWith({ [CONFIG]: INDEXED, 'docs/sub/a.md': 'a\n' });
    const modules = ['frontmatter', 'body-structure'];
    // ACT
    const { stdout } = await answer(root, ['check']);
    // ASSERT
    expect(JSON.parse(stdout)).toMatchObject({ modules });
  });
});

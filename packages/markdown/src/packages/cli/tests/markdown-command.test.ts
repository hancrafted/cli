import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { AbsolutePath, CallPlace, Io } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { createMarkdownCommand } from '../index.ts';
import { configsOnDisk } from './configs-on-disk.impure.ts';

const placeAt = (cwd: AbsolutePath): CallPlace => ({ cwd, root: cwd, named: {} });

const FRONTMATTER_CASE = fileURLToPath(new URL('../../../../fixtures/conformance/frontmatter', import.meta.url));
const STALE_RUNBOOK = '---\nstale_after: 2000-01-01T00:00:00Z\n---\n\nbody\n';
const RUNBOOK_CONFIG = [
  'markdown:',
  '  frontmatter:',
  '    rules:',
  '      - ruleId: runbooks',
  '        folders: [docs/]',
  '        intent: x',
  '        staleInstruction: Re-check the runbook.',
  '        fields:',
  '          stale_after: { presence: required, format: datetime }',
  '',
].join('\n');
const scratch: string[] = [];

function memoryIo(stdin = ''): Io & { stdout: string[] } {
  const stdout: string[] = [];
  return { stdout, out: (text) => stdout.push(text), err: () => undefined, readStdin: async () => stdin };
}

function runbookRepository(): AbsolutePath {
  const root = mkdtempSync(join(tmpdir(), 'markdown-cwd-'));
  scratch.push(root);
  mkdirSync(join(root, 'docs'));
  writeFileSync(join(root, 'hancrafted.config.yaml'), RUNBOOK_CONFIG);
  writeFileSync(join(root, 'docs', 'deploy.md'), STALE_RUNBOOK);
  return root as AbsolutePath;
}

afterAll(() => {
  for (const root of scratch) rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  it('checks the corpus at the cwd it is given, not the process directory', async () => {
    // ARRANGE
    const io = memoryIo();
    const expected = readFileSync(join(FRONTMATTER_CASE, 'expected-check.json'), 'utf8');
    // ACT
    await createMarkdownCommand(configsOnDisk(FRONTMATTER_CASE)).run(
      ['check'],
      io,
      placeAt(FRONTMATTER_CASE as AbsolutePath),
    );
    // ASSERT
    expect(io.stdout.join('')).toBe(expected);
  });

  it('resolves a relative hook path against the cwd it is given', async () => {
    // ARRANGE
    const root = runbookRepository();
    const io = memoryIo(JSON.stringify({ tool_input: { file_path: 'docs/deploy.md' } }));
    // ACT
    await createMarkdownCommand(configsOnDisk(root)).run(['assess', '--hook'], io, placeAt(root));
    // ASSERT
    expect(io.stdout.join('')).toContain('Re-check the runbook.');
  });
});

describe('failure cases', () => {
  it('refuses a check at a cwd with no config, even when the process directory has one', async () => {
    // ARRANGE
    const io = memoryIo();
    const bare = mkdtempSync(join(tmpdir(), 'markdown-bare-'));
    scratch.push(bare);
    // ACT
    const code = await createMarkdownCommand(configsOnDisk(bare)).run(['check'], io, placeAt(bare as AbsolutePath));
    // ASSERT
    expect({ code, notFound: io.stdout.join('').includes('CONFIG_NOT_FOUND') }).toEqual({
      code: 'invalidCall',
      notFound: true,
    });
  });
});

describe('edge cases', () => {
  it('finds the root from an absolute hook path whatever cwd it is given', async () => {
    // ARRANGE
    const root = runbookRepository();
    const io = memoryIo(JSON.stringify({ tool_input: { file_path: join(root, 'docs', 'deploy.md') } }));
    // ACT
    await createMarkdownCommand(configsOnDisk(FRONTMATTER_CASE)).run(
      ['assess', '--hook'],
      io,
      placeAt(FRONTMATTER_CASE as AbsolutePath),
    );
    // ASSERT
    expect(io.stdout.join('')).toContain('Re-check the runbook.');
  });
});

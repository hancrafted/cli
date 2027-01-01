import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterAll, describe, expect, it } from 'vitest';

import { promptfooBinary, stageJudgeShim } from './testing/rubric-judge.ts';

const packageRoot = path.resolve(import.meta.dirname, '../..');
const monorepoRoot = path.resolve(packageRoot, '../..');
const HARNESS_PATH = /'((?:evals\/)?harness\/[\w./-]+\.(?:ts|mjs))'/g;
const scratch = mkdtempSync(path.join(tmpdir(), 'live-lane-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function liveTests(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : liveTests(full);
    return entry.name.endsWith('.live.test.ts') ? [full] : [];
  });
}

const roots = [packageRoot, monorepoRoot];
const files = [
  ...liveTests(packageRoot),
  ...liveTests(path.join(monorepoRoot, 'packages/host/src')),
  ...liveTests(path.join(monorepoRoot, 'evals')),
];

describe('success cases', () => {
  it('stages a judge shim that names itself as the claude judge', async () => {
    // ARRANGE
    const judge = stageJudgeShim(scratch as AbsolutePath);

    // ACT
    const loaded = (await import(judge)) as { default: new (options: unknown) => { id(): string } };

    // ASSERT
    expect(new loaded.default({}).id()).toBe('agent:claude-judge');
  });

  it('finds the promptfoo binary the live rubric tests start', () => {
    // ARRANGE
    const binary = promptfooBinary;

    // ACT
    const found = existsSync(binary);

    // ASSERT
    expect(found).toBe(true);
  });
});

describe('failure cases', () => {
  it('keeps the live lane from running anything while EVALS_LIVE is unset', () => {
    // ARRANGE
    const { EVALS_LIVE: _unset, ...environment } = process.env;

    // ACT
    const run = spawnSync(
      path.join(monorepoRoot, 'node_modules/.bin/vitest'),
      ['run', '--config', 'vitest.live.config.ts'],
      { cwd: monorepoRoot, env: environment, encoding: 'utf8' },
    );

    // ASSERT
    const output = `${run.stdout}${run.stderr}`;
    expect([run.status, output.includes('set EVALS_LIVE=1 to opt in'), /Tests\s+\d/.test(output)]).toEqual([
      1,
      true,
      false,
    ]);
  });
});

describe('edge cases', () => {
  it('finds live tests to check', () => {
    // ARRANGE
    const minimum = 6;

    // ACT
    const found = files.length;

    // ASSERT
    expect(found).toBeGreaterThanOrEqual(minimum);
  });

  it('resolves every harness path a live test names', () => {
    // ARRANGE
    const named = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(HARNESS_PATH)].map(([, literal]) => ({
        file: path.relative(packageRoot, file),
        literal: literal ?? '',
      })),
    );

    // ACT
    const missing = named.filter(
      ({ literal }) =>
        !roots.some((root) => existsSync(path.join(root, literal)) || existsSync(path.join(root, 'evals', literal))),
    );

    // ASSERT
    expect(missing).toEqual([]);
  });
});

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseConfig, runProvider } from './provider-run.ts';

const FAKE = path.join(import.meta.dirname, '../../fixtures/fake-cli/fake-cli.sh');
const FAKE_SUITES = path.join(import.meta.dirname, '../../fixtures/fake-cli/suites');
const scratch = mkdtempSync(path.join(tmpdir(), 'provider-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function repo(): string {
  const root = mkdtempSync(path.join(scratch, 'repo-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: root });
  git('init', '-q');
  mkdirSync(path.join(root, 'skills/refine'), { recursive: true });
  writeFileSync(path.join(root, 'skills/refine/SKILL.md'), 'skill\n');
  git('add', '.');
  git('commit', '-q', '-m', 'one');
  return root;
}

const config = (repoRoot: string, extra = {}) => ({
  cli: 'claude',
  ref: 'HEAD',
  runs: 3,
  repoRoot,
  evalsRoot: FAKE_SUITES,
  ...extra,
});

async function withFakeCli<T>(body: () => Promise<T>): Promise<T> {
  process.env.EVALS_CLAUDE_BIN = FAKE;
  try {
    return await body();
  } finally {
    delete process.env.EVALS_CLAUDE_BIN;
  }
}

describe('runProvider', () => {
  describe('success cases', () => {
    it('runs the case three times and reports pass@3 and pass^3 for each check', async () => {
      // ARRANGE
      const target = 'fake/echo:profile-applied';

      // ACT
      const report = await withFakeCli(() => runProvider(target, parseConfig(config(repo()))));

      // ASSERT
      expect(report).toMatch(/check saw-profile: pass@3 yes, pass\^3 yes \(3\/3\)/);
      expect(report.match(/^run \d: /gm)).toHaveLength(3);
    });
  });

  describe('failure cases', () => {
    it('reports a failing check as failing on all three runs', async () => {
      // ARRANGE
      const target = 'fake/echo:known-bad';

      // ACT
      const report = await withFakeCli(() => runProvider(target, parseConfig(config(repo()))));

      // ASSERT
      expect(report).toMatch(/check saw-profile: pass@3 no, pass\^3 no \(0\/3\)/);
      expect(report).toMatch(/check informational \(informational\): pass@3 no/);
    });

    it('starts no run and reports every check skipped when the case excludes the column CLI', async () => {
      // ARRANGE
      const target = 'fake/echo:claude-only';

      // ACT
      const report = await withFakeCli(() => runProvider(target, parseConfig(config(repo(), { cli: 'copilot' }))));

      // ASSERT
      expect(report).not.toMatch(/^run \d: /m);
      expect(report).toMatch(/check saw-profile: skipped/);
      expect(report).toContain('claude');
      expect(report).toContain('saw-profile:pass@3');
    });

    it('rejects a case no suite has', async () => {
      // ARRANGE
      const target = 'fake/echo:missing';

      // ACT
      const attempt = withFakeCli(() => runProvider(target, parseConfig(config(repo()))));

      // ASSERT
      await expect(attempt).rejects.toThrow(/missing/);
    });

    it('rejects a config without a CLI', () => {
      // ACT
      const attempt = () => parseConfig({ ref: 'HEAD', runs: 3 });

      // ASSERT
      expect(attempt).toThrow(/cli/);
    });
  });

  describe('edge cases', () => {
    it('says trace not found when no Phoenix is configured', async () => {
      // ARRANGE
      const target = 'fake/echo:profile-applied';

      // ACT
      const report = await withFakeCli(() => runProvider(target, parseConfig(config(repo(), { runs: 1 }))));

      // ASSERT
      expect(report).toContain('trace not found');
    });
  });
});

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nodePorts, sourceTreeRoot } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';

const ports = nodePorts();
const ENTRY = join(sourceTreeRoot(), 'packages', 'cli', 'src', 'main.ts');
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function scratchProject(): AbsolutePath {
  const cwd = mkdtempSync(join(tmpdir(), 'main-assets-')) as AbsolutePath;
  cleanups.push(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, '.git'));
  return cwd;
}

async function runMain(args: string[], cwd = scratchProject(), variables: Record<string, string> = {}) {
  const environment = ports.machine.baseEnvironment(variables);
  return ports.proc.run({ command: process.execPath, args: [ENTRY, ...args], cwd, environment, output: 'capture' });
}

describe('success cases', () => {
  describe('main.ts under node', () => {
    it('reads the shipped packs from the source tree, from any working folder', async () => {
      // ARRANGE
      const args = ['adr', 'packs', 'list'];
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.stdout).toContain('core (required)');
      expect(actual.stdout).toContain('  HADR-001  ADR Content');
    });

    it('lists the unreleased pack in the repository that holds its sources', async () => {
      // ARRANGE
      const args = ['adr', 'packs', 'list'];
      // ACT
      const actual = await runMain(args, sourceTreeRoot());
      // ASSERT
      expect(actual.stdout).toContain('hdoc (optional, unreleased)');
    });
  });
});

describe('failure cases', () => {
  describe('main.ts under node', () => {
    it('answers an unknown adr subcommand with the usage and exit 2', async () => {
      // ARRANGE
      const args = ['adr', 'nope'];
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(2);
      expect(actual.stderr).toContain('usage: hancrafted adr');
    });

    it('refuses a relative folder for its data with one line and exit 2', async () => {
      // ARRANGE
      const variables = { HANCRAFTED_DATA_DIRECTORY: 'records' };
      // ACT
      const actual = await runMain(['issue', 'summary'], scratchProject(), variables);
      // ASSERT
      const stderr = 'hancrafted: HANCRAFTED_DATA_DIRECTORY must be an absolute path, not "records"\n';
      expect(actual).toMatchObject({ code: 2, stdout: '', stderr });
    });

    it('refuses the unreleased pack in another repository, even one with a file where the pack catalog is', async () => {
      // ARRANGE
      const cwd = scratchProject();
      mkdirSync(join(cwd, 'packages/adr/packs'), { recursive: true });
      writeFileSync(join(cwd, 'packages/adr/packs/packs.json'), 'x\n');
      // ACT
      const actual = await runMain(['adr', 'sync', '--pack', 'hdoc'], cwd);
      // ASSERT
      expect(actual.code).toBe(2);
      expect(actual.stderr).toContain('unknown optional ADR pack "hdoc"');
      expect(existsSync(join(cwd, '.archgate'))).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('main.ts under node', () => {
    it('syncs the required pack into a fresh project folder', async () => {
      // ARRANGE
      const args = ['adr', 'sync'];
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.stdout).toMatch(/adr sync: \d+ change\(s\) \(core\)/);
    });
  });
});

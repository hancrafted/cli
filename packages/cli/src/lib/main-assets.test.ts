import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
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

async function runMain(args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), 'main-assets-')) as AbsolutePath;
  cleanups.push(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, '.git'));
  const environment = ports.machine.baseEnvironment();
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

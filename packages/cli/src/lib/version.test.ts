import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { HANCRAFTED_VERSION } from './version.pure.ts';

const ports = nodePorts();
const ENTRY = join(sourceTreeRoot(), 'packages', 'cli', 'src', 'main.ts');
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

async function runMain(args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), 'main-version-')) as AbsolutePath;
  cleanups.push(() => rmSync(cwd, { recursive: true, force: true }));
  const environment = ports.machine.baseEnvironment();
  return ports.proc.run({ command: process.execPath, args: [ENTRY, ...args], cwd, environment, output: 'capture' });
}

describe('success cases', () => {
  describe('the version constant', () => {
    it("equals the hancraftedVersion of this repository's hancrafted.config.yaml", () => {
      // ARRANGE
      const config = parse(readFileSync(join(sourceTreeRoot(), 'hancrafted.config.yaml'), 'utf8')) as {
        hancraftedVersion: string;
      };
      // ACT
      const pinned = config.hancraftedVersion;
      // ASSERT
      expect(HANCRAFTED_VERSION).toBe(pinned);
    });

    it('is the version the operator chose for this release', () => {
      // ARRANGE
      const chosen = '0.3.3';
      // ACT
      const actual = HANCRAFTED_VERSION;
      // ASSERT
      expect(actual).toBe(chosen);
    });
  });

  describe('main.ts under node', () => {
    it('prints the version and exits 0 for --version, -V and version', async () => {
      // ARRANGE
      const spellings = [['--version'], ['-V'], ['version']];
      const expected = spellings.map(() => ({ code: 0, stdout: `${HANCRAFTED_VERSION}\n`, stderr: '' }));
      // ACT
      const runs = await Promise.all(spellings.map((args) => runMain(args)));
      const actual = runs.map(({ code, stdout, stderr }) => ({ code, stdout, stderr }));
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('lists the version command and flag in the root help', async () => {
      // ARRANGE
      const args = ['--help'];
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.stdout).toContain('  version ');
      expect(actual.stdout).toContain('--version');
    });

    it('answers markdown --help with exit 0 and names the command hancrafted markdown', async () => {
      // ARRANGE
      const args = ['markdown', '--help'];
      const lead = 'usage: hancrafted markdown';
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.stdout.startsWith(lead)).toBe(true);
      expect(actual.stdout).not.toMatch(/\bmh\b/);
    });
  });
});

describe('failure cases', () => {
  describe('main.ts under node', () => {
    it('names hancrafted markdown, never mh, in a markdown usage error with a reason', async () => {
      // ARRANGE
      const args = ['markdown', 'nonsense'];
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(2);
      expect(actual.stderr.startsWith('usage: hancrafted markdown')).toBe(true);
      expect(actual.stderr).toContain('hancrafted markdown: ');
      expect(actual.stderr).not.toMatch(/\bmh\b/);
    });
  });
});

describe('edge cases', () => {
  describe('main.ts under node', () => {
    it('still treats an unknown first token as an unknown command', async () => {
      // ARRANGE
      const args = ['--versions'];
      // ACT
      const actual = await runMain(args);
      // ASSERT
      expect(actual.code).toBe(2);
      expect(actual.stderr).toContain("unknown command '--versions'");
    });
  });
});

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { PARITY_PINS } from './parity-checkouts.ts';
import { type Baseline, BASELINE_FILE } from './parity-init.ts';

const SCRIPT = resolve('scripts/parity-init.ts');
const ALLOWLIST = resolve('scripts/parity-init.allowlist.json');
const PIN = PARITY_PINS.typescriptAiHarness;

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'parity-init-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

const compareWith = (baselineFile: string) =>
  spawnSync(process.execPath, [SCRIPT, join(folder, 'no-binary'), ALLOWLIST, baselineFile], { encoding: 'utf8' });

const writeBaseline = (baseline: Partial<Baseline>): string => {
  const file = join(folder, 'baseline.json');
  writeFileSync(file, JSON.stringify(baseline));
  return file;
};

describe('success cases', () => {
  describe('the committed baseline', () => {
    it('is a render of the pinned typescript-ai-harness commit', () => {
      // ARRANGE
      const expectedSource = { repository: PIN.repository, commit: PIN.commit };
      // ACT
      const baseline = JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) as Baseline;
      // ASSERT
      expect(baseline.source).toEqual(expectedSource);
    });
  });
});

describe('failure cases', () => {
  describe('the parity check', () => {
    it('fails naming the file when the baseline is missing', () => {
      // ARRANGE
      const missing = join(folder, 'missing.json');
      const expectedMessage = `parity-init: no baseline at ${missing}`;
      // ACT
      const result = compareWith(missing);
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(expectedMessage);
    });

    it('fails naming the pin when the baseline was rendered from another commit', () => {
      // ARRANGE
      const otherCommit = '0'.repeat(40);
      const file = writeBaseline({
        source: { repository: PIN.repository, commit: otherCommit },
        report: {} as never,
        tree: [],
      });
      const expectedMessage = `holds a render of ${PIN.repository} at ${otherCommit}, not of the pinned ${PIN.repository} at ${PIN.commit}`;
      // ACT
      const result = compareWith(file);
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(expectedMessage);
    });
  });
});

describe('edge cases', () => {
  describe('the parity check', () => {
    it('fails on a baseline of the pinned commit that holds no tree, rather than comparing with nothing', () => {
      // ARRANGE
      const file = writeBaseline({ source: { repository: PIN.repository, commit: PIN.commit } });
      const expectedMessage = `${file} holds no tree or no report`;
      // ACT
      const result = compareWith(file);
      // ASSERT
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(expectedMessage);
    });
  });
});

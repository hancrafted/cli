import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { discoverSuites } from './suites.ts';

const FAKE_SUITES = path.join(import.meta.dirname, '../fixtures/fake-cli/suites');
const scratch = mkdtempSync(path.join(tmpdir(), 'suites-test-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function suiteFile(root: string, relative: string, source: string): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, source);
}

describe('discoverSuites', () => {
  describe('success cases', () => {
    it('finds a suite folder two levels down, <skill>/<suite>/suite.ts, with its cases and graders', async () => {
      // ARRANGE
      const expected = ['profile-applied', 'claude-only', 'known-bad'];

      // ACT
      const suites = await discoverSuites(FAKE_SUITES);

      // ASSERT
      expect(suites.map(({ id }) => id)).toEqual(['fake/echo']);
      expect(suites[0].cases.map(({ id }) => id)).toEqual(expected);
      expect(typeof suites[0].cases[0].checks[0].grader).toBe('function');
    });
  });

  describe('failure cases', () => {
    it('rejects a suite module that does not export a Suite, naming the file', async () => {
      // ARRANGE
      const root = mkdtempSync(path.join(scratch, 'bad-'));
      suiteFile(root, 'refine/broken/suite.ts', 'export default { skill: "refine" };\n');

      // ACT
      const attempt = discoverSuites(root);

      // ASSERT
      await expect(attempt).rejects.toThrow(/refine\/broken\/suite\.ts/);
    });

    it('rejects a case whose check has no grader function', async () => {
      // ARRANGE
      const root = mkdtempSync(path.join(scratch, 'nograder-'));
      suiteFile(
        root,
        'refine/odd/suite.ts',
        'export default { id: "refine/odd", skill: "refine", cases: [{ id: "a", phase: "p", source: "s", checks: [{ id: "c" }] }] };\n',
      );

      // ACT
      const attempt = discoverSuites(root);

      // ASSERT
      await expect(attempt).rejects.toThrow(/refine\/odd\/suite\.ts/);
    });
  });

  describe('edge cases', () => {
    it('returns no suites for a folder without any', async () => {
      // ARRANGE
      const root = mkdtempSync(path.join(scratch, 'empty-'));

      // ACT
      const suites = await discoverSuites(root);

      // ASSERT
      expect(suites).toEqual([]);
    });

    it('ignores folders that hold no suite.ts, such as the core and the tracing folder', async () => {
      // ARRANGE
      const root = mkdtempSync(path.join(scratch, 'mixed-'));
      suiteFile(root, 'core/types.ts', 'export {};\n');
      suiteFile(root, 'tracing/tracing.sh', '#!/bin/sh\n');

      // ACT
      const suites = await discoverSuites(root);

      // ASSERT
      expect(suites).toEqual([]);
    });
  });
});

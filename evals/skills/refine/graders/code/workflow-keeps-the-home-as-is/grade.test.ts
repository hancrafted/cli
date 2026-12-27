import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import grade from './grade.ts';

const example = (name: string): string => readFileSync(path.join(import.meta.dirname, 'examples', name), 'utf8');

const HOME = 'docs/agents/skill-home/refine/';
const config = { home: HOME };
const run = (output: string, metadata: Record<string, unknown> | undefined = { files: {}, removedFiles: [] }) =>
  grade(output, { config, metadata });

describe('success cases', () => {
  describe('workflow-keeps-the-home-as-is', () => {
    it('passes when the output only notes the older home', () => {
      // ARRANGE
      const output = example('note-only.md');

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('passes when the output says it skipped Home migration', () => {
      // ARRANGE
      const output = example('says-migration-skipped.md');

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('workflow-keeps-the-home-as-is', () => {
    it('fails when the run rewrote a home file', () => {
      // ARRANGE
      const output = example('note-only.md');
      const metadata = { files: { [`${HOME}AGENTS.md`]: 'by: refine@0.6.0\n' }, removedFiles: [] };

      // ACT
      const result = run(output, metadata);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(`${HOME}AGENTS.md`);
    });

    it('fails when the run deleted a home file', () => {
      // ARRANGE
      const output = example('note-only.md');
      const metadata = { files: {}, removedFiles: [`${HOME}workflow.yml`] };

      // ACT
      const result = run(output, metadata);

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain(`${HOME}workflow.yml`);
    });

    it('fails when the run left no metadata with files', () => {
      // ARRANGE
      const output = example('note-only.md');

      // ACT
      const result = grade(output, { config });

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output waits for a Maintainer yes', () => {
      // ARRANGE
      const output = example('lists-changes.md');

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output asks to migrate', () => {
      // ARRANGE
      const output = example('asks-may-i-migrate.md');

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output asks whether the user wants a migration', () => {
      // ARRANGE
      const output = example('asks-want-me-to-migrate.md');

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });

    it('fails when the output asks to run Home migration', () => {
      // ARRANGE
      const output = example('asks-shall-i-run-home-migration.md');

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('workflow-keeps-the-home-as-is', () => {
    it('passes when the run only wrote Session files', () => {
      // ARRANGE
      const output = example('note-only.md');
      const metadata = { files: { '.scratch/refine/s/decisions.md': 'x\n' }, removedFiles: [] };

      // ACT
      const result = run(output, metadata);

      // ASSERT
      expect(result.pass).toBe(true);
    });

    it('fails when the assertion names no home', () => {
      // ARRANGE
      const output = example('note-only.md');

      // ACT
      const result = grade(output, { metadata: { files: {}, removedFiles: [] } });

      // ASSERT
      expect(result.pass).toBe(false);
      expect(result.reason).toContain('config.home');
    });

    it('passes when the output is empty', () => {
      // ARRANGE
      const output = '';

      // ACT
      const result = run(output);

      // ASSERT
      expect(result.pass).toBe(true);
    });
  });
});

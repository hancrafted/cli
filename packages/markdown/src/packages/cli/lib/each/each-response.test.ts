import { describe, expect, it } from 'vitest';

import { eachTermination } from './each-response.pure.ts';
import type { EachRun } from './each.types.ts';

const checkOutput = (governedFiles: number): string =>
  JSON.stringify({
    command: 'check',
    modules: [],
    root: 'r',
    config: 'c',
    result: { summary: { governedFiles, invalidFiles: 0, totalViolations: 0 }, files: [] },
  });

const run = (overrides: Partial<EachRun>): EachRun => ({
  root: 'skills/a',
  config: 'skills/a/hancrafted.config.yaml',
  code: 0,
  stdout: checkOutput(1),
  stderr: '',
  configLines: [],
  ...overrides,
});

describe('success cases', () => {
  describe('eachTermination', () => {
    it('answers one typed document with the each discriminator', () => {
      // ARRANGE
      const runs = [run({})];
      // ACT
      const body = JSON.parse(eachTermination('skills', { runs, ungoverned: ['skills/g'] }).stdout);
      // ASSERT
      expect(Object.keys(body)).toEqual(['command', 'each', 'runs', 'ungoverned']);
      expect(body.command).toBe('each');
    });
  });
});

describe('failure cases', () => {
  describe('eachTermination', () => {
    it('fails a folder whose config governs no file, and says so', () => {
      // ARRANGE
      const runs = [run({ stdout: checkOutput(0) })];
      // ACT
      const done = eachTermination('skills', { runs, ungoverned: [] });
      const first = JSON.parse(done.stdout).runs[0];
      // ASSERT
      expect(done.code).toBe(1);
      expect(first.exit).toBe(1);
      expect(first.governsNothing).toBe(true);
    });

    it('prints one stderr line naming the folder and the config of a run that governs no file', () => {
      // ARRANGE
      const runs = [run({ root: 'skills/a', stdout: checkOutput(0) }), run({ root: 'skills/b' })];
      // ACT
      const { stderr } = eachTermination('skills', { runs, ungoverned: [] });
      // ASSERT
      expect(stderr).toBe(
        'skills/a: skills/a/hancrafted.config.yaml governs no file (design-ADR 0012 §5); move or scope the config\n',
      );
    });

    it('attributes each run stderr to its folder', () => {
      // ARRANGE
      const runs = [run({ root: 'skills/a', stderr: 'one\ntwo\n' }), run({ root: 'skills/b', stderr: 'three\n' })];
      // ACT
      const { stderr } = eachTermination('skills', { runs, ungoverned: [] });
      // ASSERT
      expect(stderr).toBe('skills/a: one\nskills/a: two\nskills/b: three\n');
    });
  });
});

describe('edge cases', () => {
  describe('eachTermination', () => {
    it('prints a line about the config as it is, because it names the folder already', () => {
      // ARRANGE
      const line = 'skills/a/hancrafted.config.yaml:2: markdown.rules is no key';
      const runs = [run({ code: 2, configLines: [line], stderr: 'warn\n' })];
      // ACT
      const { stderr } = eachTermination('skills', { runs, ungoverned: [] });
      // ASSERT
      expect(stderr).toBe(`${line}\nskills/a: warn\n`);
    });

    it('keeps the run stderr before the governs-nothing line of the same folder', () => {
      // ARRANGE
      const runs = [run({ stdout: checkOutput(0), stderr: 'warn\n' })];
      // ACT
      const { stderr } = eachTermination('skills', { runs, ungoverned: [] });
      // ASSERT
      expect(stderr.split('\n')).toEqual([
        'skills/a: warn',
        'skills/a: skills/a/hancrafted.config.yaml governs no file (design-ADR 0012 §5); move or scope the config',
        '',
      ]);
    });

    it('keeps exit 2 over the governs-nothing exit 1', () => {
      // ARRANGE
      const runs = [run({ stdout: checkOutput(0) }), run({ code: 2, stdout: '' })];
      // ACT
      const done = eachTermination('skills', { runs, ungoverned: [] });
      // ASSERT
      expect(done.code).toBe(2);
    });
  });
});

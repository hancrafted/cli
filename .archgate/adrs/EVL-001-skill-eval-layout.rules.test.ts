/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext, type Reported } from '../rule-context.testing';
import ruleSet from './EVL-001-skill-eval-layout.rules';

const parts = ruleSet.rules['eval-parts'];
const suites = ruleSet.rules['suite-files'];
const filesOf = (violations: Reported[]): string[] => violations.map((violation) => violation.file ?? '');
const SKILL = 'packages/evals/evals/skills/echo/';
const SMOKE = 'packages/evals/evals/harness/smoke/';

const wellFormed = (folder: string): Record<string, string> => ({
  [`${folder}promptfooconfig.yaml`]: 'tests: cases/*/*.json',
  [`${folder}cases/echo/echo.json`]: '[]',
  [`${folder}cases/echo/proof/proof.json`]: '{}',
  [`${folder}cases/echo/proof/ECHO01.good.md`]: 'good',
  [`${folder}fixtures/note-present/.hidden/note.md`]: 'note',
  [`${folder}graders/code/saw-note/grade.ts`]: 'export default 1;',
});

describe('success cases', () => {
  it('passes a skill eval and a smoke suite that hold only the config, cases, fixtures and graders', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({ ...wellFormed(SKILL), ...wellFormed(SMOKE) });
    // ACT
    await parts.check(ctx);
    await suites.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes a skill eval with a config alone and a repository without a smoke suite', async () => {
    // ARRANGE
    const config = 'evals/skills/bare/promptfooconfig.yaml';
    const { ctx, violations } = fakeRuleContext({ [config]: 'tests: []' });
    // ACT
    await parts.check(ctx);
    await suites.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('passes files outside an eval, such as the shared graders and harness tests', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'packages/evals/evals/harness/launcher.test.ts': 'test',
      'packages/evals/evals/harness/graders/verdict.pure.ts': 'export {};',
    });
    // ACT
    await parts.check(ctx);
    await suites.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a test that sits directly in evals/skills/', async () => {
    // ARRANGE
    const loose = 'packages/evals/evals/skills/layout.test.ts';
    const { ctx, violations } = fakeRuleContext({ ...wellFormed(SKILL), [loose]: 'test' });
    // ACT
    await parts.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([loose]);
    expect(violations[0]?.message).toContain('(EVL-001 [eval-parts])');
  });

  it('fails a skill folder without its promptfoo config', async () => {
    // ARRANGE
    const files = wellFormed(SKILL);
    delete files[`${SKILL}promptfooconfig.yaml`];
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await parts.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([SKILL]);
  });

  it('fails a skill test, a committed run result and an unknown folder beside the config', async () => {
    // ARRANGE
    const extras = [`${SKILL}signals.test.ts`, `${SKILL}results/`, `${SKILL}notes/`];
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(SKILL),
      [`${SKILL}signals.test.ts`]: 'test',
      [`${SKILL}results/run-1.json`]: '{}',
      [`${SKILL}results/run-2.json`]: '{}',
      [`${SKILL}notes/a.md`]: 'a',
    });
    // ACT
    await parts.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual([...extras].sort());
  });

  it('fails a smoke suite that holds a run report or lacks its config', async () => {
    // ARRANGE
    const files: Record<string, string> = { ...wellFormed(SMOKE), [`${SMOKE}report.md`]: 'report' };
    delete files[`${SMOKE}promptfooconfig.yaml`];
    const { ctx, violations } = fakeRuleContext(files);
    // ACT
    await parts.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual([SMOKE, `${SMOKE}report.md`].sort());
  });

  it('fails a loose case file, a suite without its case file and a stale case file', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(SKILL),
      [`${SKILL}cases/echo.json`]: '[]',
      [`${SKILL}cases/echo/old.json`]: '[]',
      [`${SKILL}cases/spec/proof/proof.json`]: '{}',
    });
    // ACT
    await suites.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual(
      [`${SKILL}cases/echo.json`, `${SKILL}cases/echo/old.json`, `${SKILL}cases/spec/`].sort(),
    );
    expect(violations[0]?.message).toContain('(EVL-001 [suite-files])');
  });

  it('fails a smoke suite whose case file sits in a folder named for another suite', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      [`${SMOKE}promptfooconfig.yaml`]: 'tests: cases/*/*.json',
      [`${SMOKE}cases/smoke/echo.json`]: '[]',
    });
    // ACT
    await suites.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual([`${SMOKE}cases/smoke/`, `${SMOKE}cases/smoke/echo.json`].sort());
  });
});

describe('edge cases', () => {
  it('fails a hidden file beside the config and a hidden file directly in evals/skills/', async () => {
    // ARRANGE
    const hidden = [`${SKILL}.DS_Store`, 'packages/evals/evals/skills/.DS_Store'];
    const { ctx, violations } = fakeRuleContext({ ...wellFormed(SKILL), [hidden[0]]: '', [hidden[1]]: '' });
    // ACT
    await parts.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual([...hidden].sort());
  });

  it('fails a hidden file in a suite folder and a proof file in place of the proof folder', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed(SKILL),
      [`${SKILL}cases/echo/.draft.json`]: '[]',
      [`${SKILL}cases/spec/spec.json`]: '[]',
      [`${SKILL}cases/spec/proof`]: '{}',
    });
    // ACT
    await suites.check(ctx);
    // ASSERT
    expect(filesOf(violations).sort()).toEqual([`${SKILL}cases/echo/.draft.json`, `${SKILL}cases/spec/proof`].sort());
  });

  it('checks a root-level evals tree and reads a nested eval path inside a fixture as fixture data', async () => {
    // ARRANGE
    const nested = 'evals/skills/echo/fixtures/copy/evals/skills/loose.test.ts';
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed('evals/skills/echo/'),
      [nested]: 'test',
      'evals/harness/smoke/cases/smoke/smoke.json': '[]',
    });
    // ACT
    await parts.check(ctx);
    await suites.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual(['evals/harness/smoke/']);
  });

  it.each(['suites/echo/', 'apps/[shop]/checks/echo/', 'evals/skills/acceptance/'])(
    'finds the suite in %s by its promptfoo config',
    async (folder) => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({
        ...wellFormed(folder),
        [`${folder}notes.md`]: 'note',
        [`${folder}cases/old.json`]: '[]',
      });
      // ACT
      await parts.check(ctx);
      await suites.check(ctx);
      // ASSERT
      expect(filesOf(violations)).toEqual([`${folder}notes.md`, `${folder}cases/old.json`]);
    },
  );

  it('leaves out the test data in acceptance/, a config inside a fixture and a config at the root', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed('suites/echo/'),
      'suites/echo/fixtures/copy/promptfooconfig.yaml': 'tests: []',
      'suites/echo/fixtures/copy/notes.md': 'note',
      'suites/echo/fixtures/copy/evals/skills/loose.test.ts': 'test',
      'packages/shop/acceptance/cases/a/input/suite/promptfooconfig.yaml': 'tests: []',
      'packages/shop/acceptance/cases/a/input/suite/notes.md': 'note',
      'packages/shop/acceptance/cases/a/input/evals/skills/loose.test.ts': 'test',
      'promptfooconfig.yaml': 'tests: []',
      'README.md': 'a project',
    });
    // ACT
    await parts.check(ctx);
    await suites.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('still checks each skill folder when a promptfoo config sits directly in evals/skills/', async () => {
    // ARRANGE
    const loose = 'evals/skills/promptfooconfig.yaml';
    const { ctx, violations } = fakeRuleContext({
      ...wellFormed('evals/skills/echo/'),
      'evals/skills/echo/notes.md': 'note',
      [loose]: 'tests: []',
    });
    // ACT
    await parts.check(ctx);
    // ASSERT
    expect(filesOf(violations)).toEqual([loose, 'evals/skills/echo/notes.md']);
  });
});

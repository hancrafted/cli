import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { Answers } from '../plan/plan.types.ts';
import { evalWorkflow } from './eval-manual-workflow.pure.ts';
import { ignoredResults } from './suite-folders.pure.ts';

interface Step {
  readonly name?: string;
  readonly run?: string;
  readonly with?: { readonly path?: string };
}

interface Workflow {
  readonly on: {
    readonly workflow_dispatch: { readonly inputs: { readonly skill: { readonly description: string } } };
  };
  readonly jobs: { readonly eval: { readonly steps: readonly Step[] } };
}

const answersWith = (suiteFolders?: readonly string[]): Answers => ({
  integrations: ['evals-manual'],
  ...(suiteFolders === undefined ? {} : { suiteFolders }),
});

const workflowFor = (suiteFolders?: readonly string[]): Workflow =>
  parse(evalWorkflow({ answers: answersWith(suiteFolders), facts: {} } as never)) as Workflow;

const stepNamed = (flow: Workflow, name: string): Step => flow.jobs.eval.steps.find((step) => step.name === name) ?? {};

const made: string[] = [];

afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true });
});

function answerOf(flow: Workflow, suite: string): string {
  const cwd = mkdtempSync(join(tmpdir(), 'suites-'));
  made.push(cwd);
  mkdirSync(join(cwd, suite), { recursive: true });
  writeFileSync(join(cwd, suite, 'promptfooconfig.yaml'), '');
  writeFileSync(join(cwd, 'step.cjs'), stepNamed(flow, 'Run the evals').run ?? '');
  const env = { PATH: '', SKILL: 'refine', PROVIDERS: '(' };
  return spawnSync(process.execPath, ['step.cjs'], { cwd, env, encoding: 'utf8' }).stderr;
}

const FOUND = 'the providers input must match';
const TWO = ['suites/', 'packages/shop/suites/'];

describe('success cases', () => {
  it.each([
    ['evals/skills/refine', undefined],
    ['suites/refine', ['suites/']],
    ['suites/refine', TWO],
    ['packages/shop/suites/refine', TWO],
    ["it's here/refine", ["it's here/"]],
  ])('finds the suite %s in the folders %s of the config', (suite, folders) => {
    // ARRANGE
    const flow = workflowFor(folders);
    // ACT
    const answer = answerOf(flow, suite);
    // ASSERT
    expect(answer).toContain(FOUND);
  });

  it('names each folder to the person who starts the run, uploads its reports and ignores its results', () => {
    // ARRANGE
    const flow = workflowFor(TWO);
    // ACT
    const actual = {
      description: flow.on.workflow_dispatch.inputs.skill.description,
      uploads: stepNamed(flow, 'Upload the report').with?.path?.trim().split('\n'),
      ignored: ignoredResults(answersWith(TWO)),
    };
    // ASSERT
    expect(actual).toEqual({
      description: 'The skill to evaluate, the folder name under suites or packages/shop/suites',
      uploads: TWO.map((folder) => `${folder}\${{ inputs.skill }}/results/*/report.md`),
      ignored: ['suites/*/results/', 'packages/shop/suites/*/results/'],
    });
  });
});

describe('failure cases', () => {
  it('refuses a suite that is in the default folder when the config names another one', () => {
    // ARRANGE
    const flow = workflowFor(['suites/']);
    // ACT
    const answer = answerOf(flow, 'evals/skills/refine');
    // ASSERT
    expect(answer).toContain('names no folder under suites');
  });
});

describe('edge cases', () => {
  it('keeps a folder name that looks like an expression of GitHub as text', () => {
    // ARRANGE
    const flow = workflowFor(['${{ github.token }}/']);
    const evaluated = (text = '') => text.replaceAll("${{ '${{' }}", '<literal>');
    // ACT
    const actual = [
      flow.on.workflow_dispatch.inputs.skill.description,
      stepNamed(flow, 'Run the evals').run,
      stepNamed(flow, 'Upload the report').with?.path,
    ].map(evaluated);
    // ASSERT
    expect(actual.filter((text) => text.includes('${{ github.token'))).toEqual([]);
    expect(actual.filter((text) => text.includes('<literal> github.token }}'))).toHaveLength(3);
    expect(actual[1]).not.toContain("\\'<literal>");
  });

  it.each([
    ['#suites/', '\\#suites/*/results/'],
    ['!suites/', '\\!suites/*/results/'],
    ['a[1]/', 'a\\[1]/*/results/'],
  ])('ignores the results of %s and not what git would read as a pattern', (folder, line) => {
    // ARRANGE
    const answers = answersWith([folder]);
    // ACT
    const actual = ignoredResults(answers);
    // ASSERT
    expect(actual).toEqual([line]);
  });
});

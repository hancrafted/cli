/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-014-this-repository-gates-itself.rules';

const CI = '.github/workflows/ci.yml';
const BUILD = 'npm run -s build:bin:linux-x64';

const share = (value: string): string => `\n        env:\n          CI_SHARD: ${value}`;
const SHARE_OF_THE_MATRIX = share('${{ strategy.job-index }}/${{ strategy.job-total }}');

const workflow = (...commands: string[]): string => commands.map((command) => `      - run: ${command}`).join('\n');

const REPOSITORY = {
  '.husky/pre-commit': '#!/bin/sh\nnode packages/cli/src/main.ts verify commit --from-hook\n',
  '.husky/pre-push': '#!/bin/sh\nnode packages/cli/src/main.ts verify push --from-hook\n',
  'package.json': JSON.stringify({ scripts: { gate: 'node packages/cli/src/main.ts verify all' } }),
  'hancrafted.config.yaml': JSON.stringify({ init: { ciBinary: { command: BUILD } } }),
  [CI]: workflow(
    'npm ci',
    `'${BUILD}'`,
    '|',
    'hancrafted verify static',
    'hancrafted verify unit',
    'hancrafted verify slow',
    'hancrafted verify build',
    'hancrafted verify acceptance',
  ),
};

async function messages(rule: keyof typeof ruleSet.rules, changed: Record<string, string>): Promise<string[]> {
  const { ctx, violations } = fakeRuleContext({ ...REPOSITORY, ...changed });
  await ruleSet.rules[rule].check(ctx);
  return violations.map(({ message }) => message);
}

describe('success cases', () => {
  it.each(['self-gate', 'checks-enter-a-plan'] as const)('%s passes a repository that gates itself', async (rule) => {
    // ARRANGE
    const unchanged = {};
    // ACT
    const actual = await messages(rule, unchanged);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a hook that calls an installed release', { '.husky/pre-push': 'hancrafted verify push --from-hook\n' }],
    ['a hook with a second command', { '.husky/pre-commit': `${REPOSITORY['.husky/pre-commit']}npx archgate check\n` }],
    ['another gate script', { 'package.json': JSON.stringify({ scripts: { gate: 'hancrafted verify all' } }) }],
    ['a config without init.ciBinary', { 'hancrafted.config.yaml': JSON.stringify({ ciBinary: { command: BUILD } }) }],
    ['CI without a plan', { [CI]: REPOSITORY[CI].replace('hancrafted verify unit', 'npm ci') }],
    ['CI without the acceptance plan', { [CI]: REPOSITORY[CI].replace('hancrafted verify acceptance', 'npm ci') }],
    ['CI without the slow plan', { [CI]: REPOSITORY[CI].replace('hancrafted verify slow', 'npm ci') }],
    ['a share with a fixed number of jobs', { [CI]: `${REPOSITORY[CI]}${share('0/2')}` }],
    ['CI without the build of the binary', { [CI]: REPOSITORY[CI].replace(BUILD, 'npm ci') }],
    [
      'CI that downloads a release',
      { [CI]: `${REPOSITORY[CI]}\n          curl https://github.com/a/b/releases/download/v1/x` },
    ],
  ])('self-gate fails %s', async (_name, changed) => {
    // ARRANGE
    const rule = 'self-gate';
    // ACT
    const actual = await messages(rule, changed);
    // ASSERT
    expect(actual).toHaveLength(1);
  });

  it('checks-enter-a-plan fails a check that is a step of its own', async () => {
    // ARRANGE
    const changed = { [CI]: `${REPOSITORY[CI]}\n${workflow('npm run check:docs')}` };
    // ACT
    const actual = await messages('checks-enter-a-plan', changed);
    // ASSERT
    expect(actual).toEqual([expect.stringContaining("'npm run check:docs' as a step of its own")]);
  });
});

describe('edge cases', () => {
  it('self-gate passes jobs that take their share of a plan from the matrix', async () => {
    // ARRANGE
    const changed = { [CI]: `${REPOSITORY[CI]}${SHARE_OF_THE_MATRIX}` };
    // ACT
    const actual = await messages('self-gate', changed);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('checks-enter-a-plan fails a check that is chained to an install', async () => {
    // ARRANGE
    const changed = { [CI]: `${REPOSITORY[CI]}\n${workflow('npm ci --ignore-scripts&&tsc --noEmit')}` };
    // ACT
    const actual = await messages('checks-enter-a-plan', changed);
    // ASSERT
    expect(actual).toHaveLength(1);
  });

  it('checks-enter-a-plan passes an install with a flag', async () => {
    // ARRANGE
    const changed = { [CI]: `${REPOSITORY[CI]}\n${workflow('npm ci --ignore-scripts')}` };
    // ACT
    const actual = await messages('checks-enter-a-plan', changed);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('self-gate fails when the hooks and the workflow are gone', async () => {
    // ARRANGE
    const { ctx, violations } = fakeRuleContext({
      'package.json': REPOSITORY['package.json'],
      'hancrafted.config.yaml': REPOSITORY['hancrafted.config.yaml'],
    });
    // ACT
    await ruleSet.rules['self-gate'].check(ctx);
    // ASSERT
    expect(violations).toHaveLength(8);
  });
});

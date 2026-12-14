import type { PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { indent, job, setupSteps } from './github-ci-steps.pure.ts';

export const EVAL_SECRETS = ['ANTHROPIC_API_KEY', 'COPILOT_GITHUB_TOKEN'] as const;

const CLAUDE_CODE_VERSION = '2.1.346';
const COPILOT_VERSION = '1.0.126';

const HEADER = [
  'name: Eval',
  '',
  '# Live skill evals spend subscription runs, so this workflow starts only by hand (Actions, Eval, Run workflow).',
  '# It has no push, pull_request or schedule trigger. EVALS_LIVE=1 is set on the one job that runs the evals.',
  '# Repository secrets: ANTHROPIC_API_KEY for the claude provider, COPILOT_GITHUB_TOKEN for the copilot provider.',
  '# A secret reaches only the run step as an environment variable, and nothing prints it.',
  'on:',
  '  workflow_dispatch:',
  '    inputs:',
  '      skill:',
  '        description: The skill to evaluate, the folder name under evals/skills',
  '        required: true',
  '        type: string',
  '      providers:',
  '        description: Only the providers whose label or id matches this regular expression (empty runs them all)',
  '        required: false',
  "        default: ''",
  '        type: string',
  '',
  'permissions:',
  '  contents: read',
  '',
  'concurrency:',
  '  group: ${{ github.workflow }}',
  '  cancel-in-progress: false',
  '',
  'jobs:',
];

const RUN_EVAL = [
  '- name: Run the evals',
  '  shell: node {0}',
  '  env:',
  ...EVAL_SECRETS.map((secret) => `    ${secret}: \${{ secrets.${secret} }}`),
  '    SKILL: ${{ inputs.skill }}',
  '    PROVIDERS: ${{ inputs.providers }}',
  '  run: |',
  "    const { spawnSync } = require('node:child_process');",
  "    const { env, exit } = require('node:process');",
  "    const filter = env.PROVIDERS ? ['--filter-providers', env.PROVIDERS] : [];",
  "    const run = spawnSync('hancrafted', ['eval', env.SKILL, ...filter], { stdio: 'inherit' });",
  '    exit(run.status ?? 1);',
];

const INSTALL_AGENTS = [
  '- name: Install the agent CLIs',
  `  run: npm install --global @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION} @github/copilot@${COPILOT_VERSION}`,
];

export function evalWorkflow(input: Pick<PlanInput, 'answers' | 'facts'>): string {
  const evalJob = job('eval', [
    'name: live evals',
    'runs-on: ubuntu-latest',
    'timeout-minutes: 120',
    'env:',
    "  EVALS_LIVE: '1'",
    'steps:',
    ...indent([...setupSteps(has(input, 'archgate')), ...INSTALL_AGENTS, ...RUN_EVAL], 2),
  ]);
  return `${[...HEADER, ...evalJob].join('\n')}\n`;
}

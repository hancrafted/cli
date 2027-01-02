import type { Answers, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { actionUses } from './action-pins.pure.ts';
import { binaryJob, indent, job, needsBinary, setupSteps } from './github-ci-steps.pure.ts';
import { reportPaths, suiteDescription, suiteLookup } from './suite-folders.pure.ts';

const EVAL_SECRETS = ['ANTHROPIC_API_KEY', 'COPILOT_GITHUB_TOKEN'] as const;

const CLAUDE_CODE_VERSION = '2.1.346';
const COPILOT_VERSION = '1.0.126';

const header = (answers: Answers): string[] => [
  'name: Eval',
  '',
  '# Live skill evals spend subscription runs, so this workflow starts only by hand (Actions, Eval, Run workflow).',
  '# It has no push, pull_request or schedule trigger. EVALS_LIVE=1 is set on the one job that runs the evals.',
  '# Repository secrets: ANTHROPIC_API_KEY for the claude provider, COPILOT_GITHUB_TOKEN for the copilot provider.',
  '# A secret reaches only the run step as an environment variable, and nothing prints it.',
  '# The job runs under the evals environment: restrict that environment to the default branch (Settings, Environments, Deployment branches).',
  'on:',
  '  workflow_dispatch:',
  '    inputs:',
  '      skill:',
  `        description: ${suiteDescription(answers)}`,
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

const SKILL_PATTERN = '^[a-z0-9][a-z0-9-]*$';
const PROVIDERS_PATTERN = '^([A-Za-z0-9][A-Za-z0-9._|()*+?-]*)?$';

const runEval = (answers: Answers): string[] => [
  '- name: Run the evals',
  '  shell: node {0}',
  '  env:',
  ...EVAL_SECRETS.map((secret) => `    ${secret}: \${{ secrets.${secret} }}`),
  '    SKILL: ${{ inputs.skill }}',
  '    PROVIDERS: ${{ inputs.providers }}',
  '  run: |',
  "    const { spawnSync } = require('node:child_process');",
  "    const fs = require('node:fs');",
  "    const { env, exit } = require('node:process');",
  '    const refuse = (message) => {',
  "      console.error('::error::' + message);",
  '      exit(1);',
  '    };',
  `    if (!/${SKILL_PATTERN}/.test(env.SKILL)) refuse('the skill input must match ${SKILL_PATTERN}');`,
  `    ${suiteLookup(answers)}`,
  `    if (!/${PROVIDERS_PATTERN}/.test(env.PROVIDERS)) refuse('the providers input must match ${PROVIDERS_PATTERN}');`,
  "    const filter = env.PROVIDERS ? ['--filter-providers', env.PROVIDERS] : [];",
  "    const run = spawnSync('hancrafted', ['evals', env.SKILL, ...filter], { stdio: 'inherit' });",
  '    exit(run.status ?? 1);',
];

const uploadReport = (answers: Answers): string[] => [
  '- name: Upload the report',
  '  if: always()',
  `  uses: ${actionUses('uploadArtifact')}`,
  '  with:',
  '    name: eval-report',
  ...indent(reportPaths(answers), 4),
  '    if-no-files-found: ignore',
];

const INSTALL_AGENTS = [
  '- name: Install the agent CLIs',
  `  run: npm install --global @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION} @github/copilot@${COPILOT_VERSION}`,
];

export function evalWorkflow(input: Pick<PlanInput, 'answers' | 'facts'>): string {
  const { answers } = input;
  const { ciBinary: binary } = answers;
  const evalJob = job('eval', [
    'name: live evals',
    ...needsBinary(binary),
    'environment: evals',
    'runs-on: ubuntu-latest',
    'timeout-minutes: 120',
    'env:',
    "  EVALS_LIVE: '1'",
    'steps:',
    ...indent(
      [...setupSteps(has(input, 'archgate'), binary), ...INSTALL_AGENTS, ...runEval(answers), ...uploadReport(answers)],
      2,
    ),
  ]);
  const binaryLines = binary === undefined ? [] : [...binaryJob(binary), ''];
  return `${[...header(answers), ...binaryLines, ...evalJob].join('\n')}\n`;
}

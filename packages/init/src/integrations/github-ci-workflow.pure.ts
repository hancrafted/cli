import type { CiBinary, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import {
  BINARY_JOB,
  SETUP_BUN,
  binaryJob,
  checkoutWithBinary,
  indent,
  job,
  needsBinary,
  setupSteps,
  yamlQuote,
} from './github-ci-steps.pure.ts';

const CHANGES_JOB = 'changes';

const SKIPPABLE_JOBS = ['unit', 'build'] as const;

const SKIPPABLE_LIST = `[${SKIPPABLE_JOBS.map((id) => `'${id}'`).join(', ')}]`;

const SKIP = 'skip';

type Facing = Pick<PlanInput, 'answers' | 'facts'>;

function header(ctx: Facing): string[] {
  const branch = ctx.facts.defaultBranch;
  const mainRef = yamlQuote(`refs/heads/${branch}`);
  return [
    'name: CI',
    '',
    `# Pushes to ${branch} and every pull request. A branch with an open pull request runs once, on the pull request.`,
    '# Every pull request and every push runs the static, unit and build jobs, with one exception: a docs-only pull',
    '# request (project.documentFiles in hancrafted.config.yaml) skips unit and build when their plans have no step left to run.',
    '# The gate job is the one check to require in branch protection.',
    'on:',
    '  push:',
    `    branches: [${yamlQuote(branch)}]`,
    '  pull_request:',
    '',
    'permissions:',
    '  contents: read',
    '',
    '# A newer push to a branch cancels its older run. A run on the default branch is never cancelled.',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    `  cancel-in-progress: \${{ github.ref != ${mainRef} }}`,
    '',
    'jobs:',
  ];
}

interface CheckJob {
  id: string;
  archgate: boolean;
  steps: string[];
  binary?: CiBinary;
  bun: boolean;
  skippable: boolean;
}

function startsUnlessSkippable(id: string, binary: CiBinary | undefined): string {
  const binaryBuilt = binary === undefined ? '' : ` && needs.${BINARY_JOB}.result == 'success'`;
  const skips = `needs.${CHANGES_JOB}.result == 'success' && needs.${CHANGES_JOB}.outputs.${id} == '${SKIP}'`;
  return `if: \${{ !cancelled()${binaryBuilt} && !(${skips}) }}`;
}

function checkJob({ id, archgate, steps, binary, bun, skippable }: CheckJob): string[] {
  return job(id, [
    `name: ${id}`,
    ...needsBinary(binary, skippable ? [CHANGES_JOB] : []),
    ...(skippable ? [startsUnlessSkippable(id, binary)] : []),
    'runs-on: ubuntu-latest',
    'timeout-minutes: 15',
    'steps:',
    ...indent([...setupSteps(archgate, binary), ...(bun ? SETUP_BUN : []), ...steps], 2),
  ]);
}

const changesJob = (binary: CiBinary | undefined): string[] =>
  job(CHANGES_JOB, [
    `name: ${CHANGES_JOB}`,
    ...needsBinary(binary),
    "if: github.event_name == 'pull_request'",
    'runs-on: ubuntu-latest',
    'timeout-minutes: 15',
    'outputs:',
    ...SKIPPABLE_JOBS.map((id) => `  ${id}: \${{ steps.verdicts.outputs.${id} }}`),
    'steps:',
    ...indent(
      [
        ...checkoutWithBinary(binary),
        '- name: Ask which jobs have nothing to run',
        '  id: verdicts',
        '  shell: node {0}',
        '  run: |',
        "    const { execFileSync } = require('node:child_process');",
        "    const { appendFileSync } = require('node:fs');",
        "    const { env } = require('node:process');",
        `    for (const plan of ${SKIPPABLE_LIST}) {`,
        "      const verdict = execFileSync('hancrafted', ['verify', plan, '--skippable'], { encoding: 'utf8' }).trim();",
        "      console.log(plan + ': ' + verdict);",
        "      appendFileSync(env.GITHUB_OUTPUT, plan + '=' + verdict + '\\n');",
        '    }',
      ],
      2,
    ),
  ]);

function gateJob(): string[] {
  return job('gate', [
    'name: gate',
    `needs: [${CHANGES_JOB}, static, unit, build]`,
    'if: always()',
    'runs-on: ubuntu-latest',
    'steps:',
    '  - name: Require every check to have passed',
    '    shell: node {0}',
    '    env:',
    '      NEEDS: ${{ toJSON(needs) }}',
    '    run: |',
    "      const { env, exit } = require('node:process');",
    '      const needs = JSON.parse(env.NEEDS);',
    `      const { ${CHANGES_JOB} } = needs;`,
    `      const saidSkip = (id) => ${CHANGES_JOB}.result === 'success' && ${CHANGES_JOB}.outputs[id] === '${SKIP}';`,
    `      const maySkip = (id) => ${SKIPPABLE_LIST}.includes(id) && saidSkip(id);`,
    "      const accepted = (id) => needs[id].result === 'success' || (needs[id].result === 'skipped' && maySkip(id));",
    "      const refused = ['static', 'unit', 'build'].filter((id) => !accepted(id));",
    "      for (const id of refused) console.error('::error::' + id + ': ' + needs[id].result);",
    '      if (refused.length > 0) exit(1);',
    "      console.log('static, unit and build passed, or had nothing to run on a docs-only change');",
  ]);
}

const CHECKS = [
  { id: 'static', name: 'Static checks', plan: 'static', buildsWithBun: false, skippable: false },
  { id: 'unit', name: 'Fast test suite', plan: 'unit', buildsWithBun: false, skippable: true },
  { id: 'build', name: 'Build and build tests', plan: 'build', buildsWithBun: true, skippable: true },
] as const;

const NOTES: Record<string, string> = {
  build: '  # With no build script and no build-plan step, this job passes and prints only the verify:build line.',
};

export function ciWorkflow(ctx: Facing): string {
  const archgate = has(ctx, 'archgate');
  const { ciBinary: binary } = ctx.answers;
  const checks = CHECKS.flatMap(({ id, name, plan, buildsWithBun, skippable }) => [
    ...(NOTES[id] === undefined ? [] : [NOTES[id]]),
    ...checkJob({
      id,
      archgate,
      binary,
      skippable,
      bun: buildsWithBun && binary !== undefined,
      steps: [`- name: ${name}`, `  run: ${verifyCommand(plan)}`],
    }),
    '',
  ]);
  const lines = [
    ...header(ctx),
    ...(binary === undefined ? [] : [...binaryJob(binary), '']),
    '  # Asks hancrafted verify which jobs a docs-only change leaves empty. If this job fails, every job runs.',
    ...changesJob(binary),
    '',
    ...checks,
    '  # Fails unless static, unit and build all passed. A skipped unit or build counts only when the changes job said skip.',
    ...gateJob(),
  ];
  return `${lines.join('\n')}\n`;
}

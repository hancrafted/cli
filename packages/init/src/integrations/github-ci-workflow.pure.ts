import type { CiBinary, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { SETUP_BUN, binaryJob, indent, job, needsBinary, setupSteps, yamlQuote } from './github-ci-steps.pure.ts';

const GATE_FAILS =
  "needs.static.result != 'success' || needs.unit.result != 'success' || needs.build.result != 'success'";

type Facing = Pick<PlanInput, 'answers' | 'facts'>;

function header(ctx: Facing): string[] {
  const branch = ctx.facts.defaultBranch;
  const mainRef = yamlQuote(`refs/heads/${branch}`);
  return [
    'name: CI',
    '',
    `# Pushes to ${branch} and every pull request. A branch with an open pull request runs once, on the pull request.`,
    '# Every pull request and every push runs the static, unit and build jobs.',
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
}

function checkJob({ id, archgate, steps, binary, bun }: CheckJob): string[] {
  return job(id, [
    `name: ${id}`,
    ...needsBinary(binary),
    'runs-on: ubuntu-latest',
    'timeout-minutes: 15',
    'steps:',
    ...indent([...setupSteps(archgate, binary), ...(bun ? SETUP_BUN : []), ...steps], 2),
  ]);
}

function gateJob(): string[] {
  return job('gate', [
    'name: gate',
    'needs: [static, unit, build]',
    'if: always()',
    'runs-on: ubuntu-latest',
    'steps:',
    '  - name: Require every check to have passed',
    `    if: ${GATE_FAILS}`,
    '    shell: node {0}',
    "    run: require('node:process').exit(1)",
    '  - name: All checks passed',
    '    shell: node {0}',
    "    run: console.log('static, unit and build passed')",
  ]);
}

const CHECKS = [
  { id: 'static', name: 'Static checks', plan: 'static', buildsWithBun: false },
  { id: 'unit', name: 'Fast test suite', plan: 'unit', buildsWithBun: false },
  { id: 'build', name: 'Build and build tests', plan: 'build', buildsWithBun: true },
] as const;

const NOTES: Record<string, string> = {
  build: '  # With no build script and no build-plan step, this job passes and prints only the verify:build line.',
};

export function ciWorkflow(ctx: Facing): string {
  const archgate = has(ctx, 'archgate');
  const { ciBinary: binary } = ctx.answers;
  const checks = CHECKS.flatMap(({ id, name, plan, buildsWithBun }) => [
    ...(NOTES[id] === undefined ? [] : [NOTES[id]]),
    ...checkJob({
      id,
      archgate,
      binary,
      bun: buildsWithBun && binary !== undefined,
      steps: [`- name: ${name}`, `  run: ${verifyCommand(plan)}`],
    }),
    '',
  ]);
  const lines = [
    ...header(ctx),
    ...(binary === undefined ? [] : [...binaryJob(binary), '']),
    ...checks,
    '  # Fails unless static, unit and build all passed, so a skipped job never stands in for a pass.',
    ...gateJob(),
  ];
  return `${lines.join('\n')}\n`;
}

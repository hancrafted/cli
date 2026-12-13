import type { PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { mutationCommand, verifyCommand } from '../plan/verify-command.pure.ts';
import { CACHE, GITHUB_SCRIPT, indent, job, setupSteps } from './github-ci-steps.pure.ts';

function mutationJob(archgate: boolean): string[] {
  return job('mutation', [
    'name: mutation gate',
    'runs-on: ubuntu-latest',
    'timeout-minutes: 120',
    'steps:',
    ...indent(setupSteps(archgate), 2),
    '  - name: Restore the mutation cache',
    `    uses: ${CACHE}`,
    '    with:',
    '      path: .fallow',
    '      key: mutation-${{ runner.os }}-${{ github.sha }}',
    '      restore-keys: mutation-${{ runner.os }}-',
    '  - name: Mutation testing over the whole codebase',
    `    run: ${mutationCommand('--gate')}`,
  ]);
}

const ISSUE_SCRIPT = [
  "const title = 'Nightly run failed';",
  'const run = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`;',
  'const body = `The nightly run failed on ${context.sha}: ${run}`;',
  "const open = await github.paginate(github.rest.issues.listForRepo, { ...context.repo, state: 'open', per_page: 100 });",
  'if (open.some((issue) => issue.title === title && !issue.pull_request)) return;',
  "await github.rest.issues.create({ ...context.repo, title, body, labels: ['needs-triage'] });",
];

function reportJob(mutation: boolean): string[] {
  return job('report', [
    'name: file an issue',
    `needs: [${mutation ? 'slow, mutation' : 'slow'}]`,
    "if: always() && contains(needs.*.result, 'failure')",
    'runs-on: ubuntu-latest',
    'permissions:',
    '  issues: write',
    'steps:',
    '  - name: File the failure',
    `    uses: ${GITHUB_SCRIPT}`,
    '    with:',
    '      script: |',
    ...indent(ISSUE_SCRIPT, 8),
  ]);
}

function slowJob(archgate: boolean): string[] {
  return job('slow', [
    'name: slow lane and test budget',
    'runs-on: ubuntu-latest',
    'timeout-minutes: 60',
    'steps:',
    ...indent(setupSteps(archgate), 2),
    '  - name: Slow lane and test budget',
    `    run: ${verifyCommand('nightly')}`,
  ]);
}

const HEADER = [
  'name: Nightly',
  '',
  '# The checks too slow for every pull request. A failure files one `needs-triage` issue, not a failed merge.',
  'on:',
  '  schedule:',
  "    - cron: '0 3 * * *'",
  '  workflow_dispatch:',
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

export function nightlyWorkflow(input: Pick<PlanInput, 'answers' | 'facts'>): string {
  const archgate = has(input, 'archgate');
  const mutation = has(input, 'mutation');
  const lines = [
    ...HEADER,
    ...slowJob(archgate),
    ...(mutation ? ['', ...mutationJob(archgate)] : []),
    '',
    ...reportJob(mutation),
  ];
  return `${lines.join('\n')}\n`;
}

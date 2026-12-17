import type { CiBinary, PlanInput } from '../plan/plan.types.ts';
import { has } from '../plan/selection.pure.ts';
import { verifyCommand } from '../plan/verify-command.pure.ts';
import { actionUses } from './action-pins.pure.ts';
import { binaryJob, indent, job, needsBinary, setupSteps } from './github-ci-steps.pure.ts';

function mutationJob(archgate: boolean, binary?: CiBinary): string[] {
  return job('mutation', [
    'name: mutation gate',
    ...needsBinary(binary),
    'runs-on: ubuntu-latest',
    'timeout-minutes: 120',
    'steps:',
    ...indent(setupSteps(archgate, binary), 2),
    '  - name: Restore the mutation cache',
    `    uses: ${actionUses('cache')}`,
    '    with:',
    '      path: .fallow',
    '      key: mutation-${{ runner.os }}-${{ github.sha }}',
    '      restore-keys: mutation-${{ runner.os }}-',
    '  - name: Mutation testing over the whole codebase',
    `    run: ${verifyCommand('mutation', '--gate')}`,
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

function reportJob(mutation: boolean, binary?: CiBinary): string[] {
  return job('report', [
    'name: file an issue',
    `needs: [${[...(binary === undefined ? [] : ['binary']), 'slow', ...(mutation ? ['mutation'] : [])].join(', ')}]`,
    "if: always() && contains(needs.*.result, 'failure')",
    'runs-on: ubuntu-latest',
    'permissions:',
    '  issues: write',
    'steps:',
    '  - name: File the failure',
    `    uses: ${actionUses('githubScript')}`,
    '    with:',
    '      script: |',
    ...indent(ISSUE_SCRIPT, 8),
  ]);
}

function slowJob(archgate: boolean, binary?: CiBinary): string[] {
  return job('slow', [
    'name: slow lane and test budget',
    ...needsBinary(binary),
    'runs-on: ubuntu-latest',
    'timeout-minutes: 60',
    'steps:',
    ...indent(setupSteps(archgate, binary), 2),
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
  const { ciBinary: binary } = input.answers;
  const lines = [
    ...HEADER,
    ...(binary === undefined ? [] : [...binaryJob(binary), '']),
    ...slowJob(archgate, binary),
    ...(mutation ? ['', ...mutationJob(archgate, binary)] : []),
    '',
    ...reportJob(mutation, binary),
  ];
  return `${lines.join('\n')}\n`;
}

import { chmodSync, cpSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { git, runHancrafted, temporaryFolder, writeFiles } from '../../../tooling/acceptance/hancrafted.ts';
import { ALL_COMMITTED, support } from './support/setups.ts';

const SUITE = 'evals/skills/greeter';
const GRADER = 'graders/code/is-polite/grade.ts';
const AGENT = 'stand-ins/claude';
const RUNS = ['--', '--repeat', '3', '--max-concurrency', '1'];

const graderThatSays = (pass: boolean): string => `
export default (output: string, { metadata }: { metadata: { files?: object } }) => ({
  pass: ${pass}, score: ${Number(pass)}, reason: output + ' with ' + JSON.stringify(metadata.files),
});
`;

const NUMBERED_AGENT = `#!/bin/bash
echo call >> "$0.calls"
number=$(grep -c call "$0.calls")
echo "file $number" > made.txt
echo '{"type":"result","is_error":false,"result":"reply '$number'"}'
`;

const TESTS = [
  {
    description: 'GRT01 · the agent is polite',
    vars: { message: 'good morning' },
    assert: [{ type: 'javascript', value: `file://${GRADER}` }],
    metadata: { id: 'GRT01', suite: 'greeter', why: 'the agent is polite' },
  },
];

function projectWithNumberedReplies(): { project: string; env: Record<string, string> } {
  const project = temporaryFolder();
  git(project, 'init', '--quiet', '--initial-branch=main');
  for (const name of ['greeter', 'claude'])
    cpSync(join(import.meta.dirname, 'projects', name, 'files'), project, { recursive: true });
  writeFiles(project, {
    [AGENT]: NUMBERED_AGENT,
    [`suite/${GRADER}`]: graderThatSays(true),
    'suite/cases/greeter/greeter.json': JSON.stringify(TESTS),
  });
  chmodSync(join(project, AGENT), 0o755);
  const env = support.setups[ALL_COMMITTED]?.(project);
  return { project, env: { ...env, EVALS_CLAUDE_BIN: join(project, AGENT) } };
}

const PROMPTFOO = 'node_modules/.bin/promptfoo';

const promptfooDuringWhich = (signal: string): string => `#!/bin/bash
[ "$1" = --version ] && echo 0.128.0 && exit 0
configs() { ls ${SUITE} | grep '^promptfooconfig.run-'; }
configs > before.txt
kill -${signal} $PPID
for _ in $(seq 100); do configs > /dev/null || break; sleep 0.05; done
configs > after.txt
echo "$$" > promptfoo.pid
`;

function projectInterruptedBy(signal: string): { project: string; env: Record<string, string> } {
  const project = temporaryFolder();
  git(project, 'init', '--quiet', '--initial-branch=main');
  cpSync(join(import.meta.dirname, 'projects/greeter/files'), project, { recursive: true });
  writeFiles(project, { [PROMPTFOO]: promptfooDuringWhich(signal) });
  chmodSync(join(project, PROMPTFOO), 0o755);
  return { project, env: { ...support.setups[ALL_COMMITTED]?.(project) } };
}

const isRunning = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

const NOTHING_LEFT = {
  before: expect.stringMatching(/^promptfooconfig\.run-[0-9a-f]{8}\.yaml\n$/),
  after: '',
  suite: ['cases', 'promptfooconfig.yaml', 'results'],
  isPromptfooRunning: false,
};

function leftBy(project: string): object {
  const read = (name: string) => readFileSync(join(project, name), 'utf8');
  return {
    before: read('before.txt'),
    after: read('after.txt'),
    suite: readdirSync(join(project, SUITE)).toSorted(),
    isPromptfooRunning: isRunning(Number(read('promptfoo.pid'))),
  };
}

describe('success cases', () => {
  it('scores the replies and files of a real run again with a changed grader and calls no agent', () => {
    // ARRANGE
    const { project, env } = projectWithNumberedReplies();
    const evaluate = (...args: string[]) => runHancrafted(['evals', 'greeter', ...args], { cwd: project, env });
    const scored = evaluate(...RUNS);
    writeFiles(join(project, SUITE), { [GRADER]: graderThatSays(false) });

    // ACT
    const regraded = evaluate('--regrade', ...RUNS);

    // ASSERT
    const files = support.observe(project);
    const reasons = (run: string) => files[`${run}/promptfoo.extract.yaml`]?.match(/reason: .*/g);
    const replies = [1, 2, 3].map((number) => `reason: reply ${number} with {"made.txt":"file ${number}\\n"}`);
    expect([scored.status, regraded.status], scored.stderr + regraded.stderr).toEqual([0, 1]);
    expect(files['new-run/report.md']).toContain('| 3/3 | 0 | pass@3 yes | pass^3 yes |');
    expect(files['second-new-run/report.md']).toContain('| 0/3 | 0 | pass@3 no | pass^3 no |');
    expect(reasons('new-run')).toEqual(replies);
    expect(reasons('second-new-run')).toEqual(replies);
    expect(files['second-new-run/promptfoo.extract.yaml']).toContain('regradedFrom: ');
    expect(readFileSync(join(project, `${AGENT}.calls`), 'utf8')).toBe('call\ncall\ncall\n');
  });
});

describe('failure cases', () => {
  it('ends a terminated run with exit 143 and removes its config before promptfoo ends', () => {
    // ARRANGE
    const { project, env } = projectInterruptedBy('SIGTERM');

    // ACT
    const interrupted = runHancrafted(['evals', 'greeter'], { cwd: project, env });

    // ASSERT
    expect(interrupted.status, interrupted.stderr).toBe(143);
    expect(leftBy(project)).toEqual(NOTHING_LEFT);
  });
});

describe('edge cases', () => {
  it('ends a run on Ctrl+C with exit 130 and removes its config before promptfoo ends', () => {
    // ARRANGE
    const { project, env } = projectInterruptedBy('SIGINT');

    // ACT
    const interrupted = runHancrafted(['evals', 'greeter'], { cwd: project, env });

    // ASSERT
    expect(interrupted.status, interrupted.stderr).toBe(130);
    expect(leftBy(project)).toEqual(NOTHING_LEFT);
  });
});

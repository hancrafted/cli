import { mkdirSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { answerOf, prepare, type Prepared } from '../../../tooling/acceptance/cases.ts';
import { REPOSITORY } from '../../../tooling/acceptance/hancrafted.ts';
import { type Tree, treeOf } from '../../../tooling/acceptance/layers.ts';
import { support } from './support/setups.ts';

const SUITE = join(REPOSITORY, 'packages/init/acceptance');
const INTERRUPTED_TOOL = join(SUITE, 'support/interrupted-tool.sh');
const HOOKS = { path: 'init/failure/hook-setup-fails', tool: 'npx', lastCommand: 'npx husky' };
const LABELS = {
  path: 'init/success/sets-up-the-chosen-integrations',
  tool: 'gh',
  lastCommand: 'gh label create wayfinder:task',
};

type Setup = typeof HOOKS;

function prepared({ path }: Setup): Prepared {
  const project = prepare({ title: path, suite: SUITE, folder: join(SUITE, 'cases', path) }, support);
  return { ...project, env: { ...project.env, STAND_IN_FAILS: '' } };
}

function interruptedDuring(project: Prepared, { tool, lastCommand }: Setup, signal: string): Prepared {
  const bin = project.env.PATH;
  mkdirSync(join(bin, 'stand-in'));
  renameSync(join(bin, tool), join(bin, 'stand-in', tool));
  symlinkSync(INTERRUPTED_TOOL, join(bin, tool));
  return { ...project, env: { ...project.env, INTERRUPTED_COMMAND: lastCommand, INTERRUPTING_SIGNAL: signal } };
}

const withoutToolCalls = ({ 'observed/tool-calls.txt': _calls, ...files }: Tree): Tree => files;

const filesOf = ({ project, observe }: Prepared): Tree => withoutToolCalls({ ...treeOf(project), ...observe(project) });

describe('success cases', () => {
  it.fails('a second init writes the same files after an interrupted one as a run that nothing disturbed', () => {
    // ARRANGE
    const undisturbed = answerOf(prepared(LABELS));
    const project = prepared(LABELS);
    answerOf(interruptedDuring(project, LABELS, 'INT'));

    // ACT
    const answer = answerOf({ ...project, env: { ...project.env, INTERRUPTED_COMMAND: 'none' } });

    // ASSERT
    expect(answer.exit).toBe(0);
    expect(withoutToolCalls(answer.files)).toEqual(withoutToolCalls(undisturbed.files));
  });
});

describe('failure cases', () => {
  it.fails.each([
    ['INT', 130],
    ['TERM', 143],
  ])('puts every file back after SIG%s during the last command, says so and exits %i', (signal, exit) => {
    // ARRANGE
    const project = prepared(HOOKS);
    const before = filesOf(project);
    const stderr = expect.stringMatching(new RegExp(`^init: .*SIG${signal}.*\\n$`)) as unknown;

    // ACT
    const answer = answerOf(interruptedDuring(project, HOOKS, signal));

    // ASSERT
    expect(answer).toMatchObject({ exit, stderr });
    expect(withoutToolCalls(answer.files)).toEqual(before);
  });
});

describe('edge cases', () => {
  it.fails('puts every file back after SIGINT while it creates the last label', () => {
    // ARRANGE
    const project = prepared(LABELS);
    const before = filesOf(project);

    // ACT
    const answer = answerOf(interruptedDuring(project, LABELS, 'INT'));

    // ASSERT
    expect(answer.exit).toBe(130);
    expect(withoutToolCalls(answer.files)).toEqual(before);
  });
});

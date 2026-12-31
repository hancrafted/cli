import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Answer, answerOf, type Case, prepare, type Prepared } from '../../../tooling/acceptance/cases.ts';
import { REPOSITORY, type Variables } from '../../../tooling/acceptance/hancrafted.ts';
import { support } from './support/setups.ts';

const SUITE = join(REPOSITORY, 'packages/init/acceptance');
const FAILED_INSTALLS = [
  ['init', 'init/failure/install-fails'],
  ['update', 'update/failure/install-fails'],
] as const;
const WORKING_INSTALL = { STAND_IN_FAILS: '' };
const interruptedBy = (signal: string): Variables => ({
  STAND_IN_FAILS: '',
  STAND_IN_INTERRUPTS: 'npm',
  STAND_IN_SIGNAL: signal,
});

function prepared(path: string): Prepared {
  const testCase: Case = { title: path, suite: SUITE, folder: join(SUITE, 'cases', path) };
  return prepare(testCase, support);
}

const withVariables = (project: Prepared, extra: Variables): Prepared => ({
  ...project,
  env: { ...project.env, ...extra },
});

const messageOf = (command: string, signal: string, stopped: string): string =>
  `${command}: stopped by SIG${signal}; ${stopped} exited with code 130. The project is back as it was before ${command}.\n`;

const undisturbedRuns = new Map<string, Answer>();

function undisturbedRun(path: string): Answer {
  const answer = undisturbedRuns.get(path) ?? answerOf(withVariables(prepared(path), WORKING_INSTALL));
  undisturbedRuns.set(path, answer);
  return answer;
}

const exitAndFiles = ({ exit, files }: Answer): Pick<Answer, 'exit' | 'files'> => ({ exit, files });

describe('success cases', () => {
  describe.each(FAILED_INSTALLS)('a second %s', (_command, path) => {
    it('writes the same files after a failed one as a run that nothing disturbed', () => {
      // ARRANGE
      const undisturbed = undisturbedRun(path);
      const project = prepared(path);
      answerOf(project);

      // ACT
      const answer = answerOf(withVariables(project, WORKING_INSTALL));

      // ASSERT
      const files = { ...undisturbed.files, 'observed/tool-calls.txt': expect.any(String) as unknown };
      expect(undisturbed.exit).toBe(0);
      expect(exitAndFiles(answer)).toEqual({ exit: 0, files });
    });
  });
});

describe('failure cases', () => {
  describe.each(FAILED_INSTALLS)('%s that a signal stops during npm install', (command, path) => {
    it.each([
      ['INT', 130],
      ['TERM', 143],
    ])('puts every file back after SIG%s, says so and exits %i', (signal, exit) => {
      // ARRANGE
      const project = prepared(path);

      // ACT
      const answer = answerOf(withVariables(project, interruptedBy(signal)));

      // ASSERT
      const { files } = project.expected;
      const stderr = messageOf(command, signal, files['observed/tool-calls.txt'].trimEnd());
      expect(answer).toMatchObject({ exit, stderr });
      expect(answer.files).toEqual(files);
    });
  });
});

describe('edge cases', () => {
  describe.each(FAILED_INSTALLS)('a second %s', (_command, path) => {
    it('writes the same files after an interrupted one as a run that nothing disturbed', () => {
      // ARRANGE
      const undisturbed = undisturbedRun(path);
      const project = prepared(path);
      answerOf(withVariables(project, interruptedBy('INT')));

      // ACT
      const answer = answerOf(withVariables(project, WORKING_INSTALL));

      // ASSERT
      const files = { ...undisturbed.files, 'observed/tool-calls.txt': expect.any(String) as unknown };
      expect(undisturbed.exit).toBe(0);
      expect(exitAndFiles(answer)).toEqual({ exit: 0, files });
    });
  });
});

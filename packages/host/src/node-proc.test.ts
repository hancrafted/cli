import { describe, expect, it } from 'vitest';
import type { AbsolutePath, ProcessEnvironment } from '@hancrafted/kernel';
import { nodeMachine } from './node-machine.ts';
import { nodeProc } from './node-proc.ts';

const cwd = process.cwd() as AbsolutePath;
const environment = (variables: Record<string, string>): ProcessEnvironment =>
  nodeMachine({}).baseEnvironment(variables);
const node = (script: string, env: ProcessEnvironment, input?: string) =>
  nodeProc.run({ command: process.execPath, args: ['-e', script], cwd, environment: env, output: 'capture', input });

const COUNT_STDIN =
  "let n = 0; process.stdin.on('data', (d) => (n += d.length)); process.stdin.on('end', () => console.log('read ' + n))";

describe('success cases', () => {
  describe('nodeProc.run', () => {
    it('hands the child a closed stdin when no input is given, which archgate would otherwise read as its file list', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node(COUNT_STDIN, env);
      // ASSERT
      expect(actual.stdout).toBe('read 0\n');
    });

    it('pipes the given input to the child', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node(COUNT_STDIN, env, 'abcd');
      // ASSERT
      expect(actual.stdout).toBe('read 4\n');
    });
  });
});

describe('failure cases', () => {
  describe('nodeProc.run', () => {
    it('rejects when the command does not exist', async () => {
      // ARRANGE
      const request = {
        command: 'no-such-command-anywhere',
        args: [],
        cwd,
        environment: environment({}),
        output: 'capture',
      } as const;
      // ACT
      const actual = nodeProc.run(request);
      // ASSERT
      await expect(actual).rejects.toThrow(/ENOENT/);
    });

    it('reports the exit code of a failing child and null for a child killed by a signal', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const exited = await node('process.exit(7)', env);
      const killed = await node("process.kill(process.pid, 'SIGKILL')", env);
      // ASSERT
      expect([exited.code, killed.code]).toEqual([7, null]);
    });
  });
});

describe('edge cases', () => {
  describe('nodeProc.run', () => {
    it('gives the child the environment it is handed and none of the parent', async () => {
      // ARRANGE
      const env = environment({ ONLY_THIS: 'yes' });
      // ACT
      const actual = await node('process.stdout.write(`${process.env.ONLY_THIS} ${process.env.HOME}`)', env);
      // ASSERT
      expect(actual.stdout).toBe('yes undefined');
    });

    it('runs the child in the cwd it is given', async () => {
      // ARRANGE
      const env = environment({});
      // ACT
      const actual = await node('process.stdout.write(process.cwd())', env);
      // ASSERT
      expect(actual.stdout).toBe(cwd);
    });
  });
});

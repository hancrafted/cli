import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath, ProcessEnvironment, ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { ADAPTERS, EXITS_WITH_THREE, LOCAL_TOOL } from './support/adapters.ts';
import { runProgram } from './support/program.ts';

const AMPLE_MILLISECONDS = 60_000;

const shell = (script: string, cwd: AbsolutePath, more: Partial<ProcessRequest> = {}): ProcessRequest => ({
  command: '/bin/sh',
  args: ['-c', script],
  cwd,
  environment: {} as ProcessEnvironment,
  output: 'capture',
  ...more,
});

const run = (script: string, more: Partial<ProcessRequest> = {}) =>
  nodePorts().proc.run(shell(script, temporaryFolder() as AbsolutePath, more));

describe('success cases', () => {
  describe.each(ADAPTERS)('%s processes', (_name, make) => {
    it('answers with the exit code and both outputs', async () => {
      // ARRANGE
      const { ports, root } = make();
      const expected = { code: 3, stdout: 'out', stderr: 'err' };

      // ACT
      const result = await ports.proc.run(shell(EXITS_WITH_THREE, root));

      // ASSERT
      expect(result).toMatchObject(expected);
    });

    it('finds a tool of the project before the one on the PATH, and else the one on the PATH', () => {
      // ARRANGE
      const { ports, root, at } = make();

      // ACT
      const found = [ports.proc.which('sh', root), ports.proc.which('ls', root)];

      // ASSERT
      expect(found).toEqual([at(LOCAL_TOOL), expect.stringMatching(/^\/.*\/ls$/)]);
    });

    it('knows its own process as alive, with a start time that stays the same', () => {
      // ARRANGE
      const { proc } = make().ports;

      // ACT
      const starts = [proc.startTime(proc.pid), proc.startTime(proc.pid)];

      // ASSERT
      expect(proc.isAlive(proc.pid)).toBe(true);
      expect(starts[0]).toMatch(/./);
      expect(starts[1]).toBe(starts[0]);
    });
  });

  describe('real processes', () => {
    it('runs in the folder and with exactly the variables that the request names', async () => {
      // ARRANGE
      const cwd = temporaryFolder() as AbsolutePath;
      const environment = { ONLY: 'this' } as Record<string, string> as ProcessEnvironment;

      // ACT
      const result = await run('/bin/pwd -P; echo "$ONLY,${HOME:-no home}"', { cwd, environment });

      // ASSERT
      expect(result.stdout).toBe(`${cwd}\nthis,no home\n`);
    });

    it('hands over the input, and an input that has ended when there is none', async () => {
      // ARRANGE
      const count = '/usr/bin/wc -c';

      // ACT
      const results = [await run(count, { input: 'four' }), await run(count)];

      // ASSERT
      expect(results.map(({ stdout }) => stdout.trim())).toEqual(['4', '0']);
    });

    it('passes the output straight through when the request says so', () => {
      // ARRANGE
      const source = `
        const { proc, machine } = host.nodePorts();
        const request = { command: '/bin/sh', args: ['-c', 'echo passed; echo through >&2'], cwd: '/' };
        const result = await proc.run({ ...request, environment: machine.baseEnvironment(), output: 'inherit' });
        process.stdout.write(JSON.stringify([result.code, result.stdout, result.stderr]));`;

      // ACT
      const outcome = runProgram(source);

      // ASSERT
      expect(outcome).toMatchObject({ stdout: 'passed\n[0,"",""]', stderr: 'through\n' });
    });

    it('names the command that starts the same program again', () => {
      // ARRANGE
      const source = 'process.stdout.write(JSON.stringify(host.nodePorts().proc.self));';

      // ACT
      const { stdout, file } = runProgram(source);

      // ASSERT
      expect(JSON.parse(stdout)).toEqual([process.execPath, file]);
    });
  });
});

describe('failure cases', () => {
  describe.each(ADAPTERS)('%s processes', (_name, make) => {
    it('finds no tool that is not installed, and no life in a process that has ended', () => {
      // ARRANGE
      const { ports, root, finishedProcess } = make();

      // ACT
      const answers = [
        ports.proc.which('no-such-tool-anywhere', root),
        ports.proc.isAlive(finishedProcess),
        ports.proc.startTime(finishedProcess),
      ];

      // ASSERT
      expect(answers).toEqual([undefined, false, undefined]);
    });
  });

  describe('real processes', () => {
    it('rejects a command that does not exist', async () => {
      // ARRANGE
      const command = 'no-such-command-anywhere';

      // ACT
      const result = run('', { command });

      // ASSERT
      await expect(result).rejects.toThrow(command);
    });

    it('stops a process at its time limit, by force when it does not listen, and says so', async () => {
      // ARRANGE
      const script = "trap 'echo asked' TERM; while :; do /bin/sleep 0.05; done";
      const limits = { timeoutMilliseconds: 1_000, killGraceMilliseconds: 200 };

      // ACT
      const result = await run(script, limits);

      // ASSERT
      expect(result).toMatchObject({ code: null, stdout: 'asked\n', timedOut: true });
    });
  });
});

describe('edge cases', () => {
  describe('real processes', () => {
    it('reports no time limit as hit for a process that ends before it, and no code for a killed one', async () => {
      // ARRANGE
      const timeoutMilliseconds = AMPLE_MILLISECONDS;

      // ACT
      const inTime = await run('echo done', { timeoutMilliseconds });
      const killed = await run('kill -9 $$');

      // ASSERT
      expect(inTime).toMatchObject({ code: 0, stdout: 'done\n', timedOut: false });
      expect(killed.code).toBeNull();
    });

    it('leaves no child of a process with a time limit behind', async () => {
      // ARRANGE
      const script = '/bin/sleep 60 >/dev/null 2>&1 & echo $!';
      const { proc } = nodePorts();

      // ACT
      const { stdout } = await run(script, { timeoutMilliseconds: AMPLE_MILLISECONDS });

      // ASSERT
      expect(Number(stdout)).toBeGreaterThan(1);
      await expect.poll(() => proc.isAlive(Number(stdout))).toBe(false);
    });
  });
});

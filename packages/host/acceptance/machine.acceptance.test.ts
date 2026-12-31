import { createServer, type Server } from 'node:net';
import { nodePorts } from '@hancrafted/host';
import { hostPorts, memoryPorts } from '@hancrafted/host/testing';
import type { Machine } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder, type Variables } from '../../../tooling/acceptance/hancrafted.ts';
import { machineIn, runProgram } from './support/program.ts';

interface Question {
  readonly variables: Variables;
  readonly extra?: Variables;
  readonly omitted?: readonly string[];
}

interface Answer {
  readonly child: Record<string, string>;
  readonly continuousIntegration: boolean;
}

const askHere =
  (machineWith: (variables: Variables) => Machine) =>
  ({ variables, extra = {}, omitted = [] }: Question): Answer => {
    const machine = machineWith(variables);
    const child = machine.baseEnvironment(extra, (name) => omitted.includes(name));
    return { child, continuousIntegration: machine.continuousIntegration };
  };

const askProgram = ({ variables, extra = {}, omitted = [] }: Question): Answer =>
  machineIn(
    variables,
    `{
      child: machine.baseEnvironment(${JSON.stringify(extra)}, (name) => ${JSON.stringify(omitted)}.includes(name)),
      continuousIntegration: machine.continuousIntegration,
    }`,
  ) as Answer;

const MACHINES: readonly (readonly [string, (question: Question) => Answer])[] = [
  ['real', askProgram],
  ['memory', askHere((variables) => memoryPorts({ variables }).machine)],
  ['host with given variables', askHere((variables) => hostPorts(variables).machine)],
];

const STATE_BELOW_HOME = process.platform === 'darwin' ? 'Library/Caches/hancrafted' : '.cache/hancrafted';

const foldersIn = (variables: Variables) => machineIn(variables, '[machine.stateDirectory, machine.configDirectory]');

const listen = (port: number): Promise<Server> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });

describe('success cases', () => {
  describe.each(MACHINES)('%s environment', (_name, ask) => {
    it('hands a child the variables of the shell, and lets an extra one win', () => {
      // ARRANGE
      const question = { variables: { KEPT: 'yes', CHANGED: 'shell' }, extra: { CHANGED: 'extra', ADDED: 'new' } };
      const expected = { KEPT: 'yes', CHANGED: 'extra', ADDED: 'new' };

      // ACT
      const { child } = ask(question);

      // ASSERT
      expect(child).toMatchObject(expected);
    });

    it('recognises a CI service by the variable CI, unless it says no', () => {
      // ARRANGE
      const values = ['true', 'False', '0', ''];
      const expected = [true, false, false, false];

      // ACT
      const recognised = values.map((CI) => ask({ variables: { CI } }).continuousIntegration);

      // ASSERT
      expect(recognised).toEqual(expected);
    });
  });

  describe('real folders', () => {
    it('keeps state and settings in the home folder of the user', () => {
      // ARRANGE
      const home = temporaryFolder();
      const expected = [`${home}/${STATE_BELOW_HOME}`, `${home}/.config/hancrafted`];

      // ACT
      const folders = foldersIn({ HOME: home });

      // ASSERT
      expect(folders).toEqual(expected);
    });

    it('moves them to the folders that the variables name', () => {
      // ARRANGE
      const variables = { HOME: '/home', HANCRAFTED_STATE_DIRECTORY: '/elsewhere/state', XDG_CONFIG_HOME: '/settings' };
      const expected = ['/elsewhere/state', '/settings/hancrafted'];

      // ACT
      const folders = foldersIn(variables);

      // ASSERT
      expect(folders).toEqual(expected);
    });
  });

  describe('real machine', () => {
    it('finds a port that is free, and another one while the first is taken', async () => {
      // ARRANGE
      const { machine } = nodePorts();

      // ACT
      const first = await machine.freeLoopbackPort();
      const holder = await listen(first);
      const second = await machine.freeLoopbackPort();
      holder.close();

      // ASSERT
      expect(second).not.toBe(first);
    });
  });

  describe('real program', () => {
    it('reads its input to the end and writes to both outputs', () => {
      // ARRANGE
      const source =
        'const io = host.nodeIo(); const text = await io.readStdin(); io.out(`<${text}>`); io.err("wrong");';

      // ACT
      const outcome = runProgram(source, { input: 'é\nend' });

      // ASSERT
      expect(outcome).toMatchObject({ status: 0, stdout: '<é\nend>', stderr: 'wrong' });
    });

    it('reads a letter whole that arrives in two parts', () => {
      // ARRANGE
      const source = 'const io = host.nodeIo(); io.out(await io.readStdin());';
      const lettersAtOddPlaces = `x${'é'.repeat(200_000)}`;

      // ACT
      const outcome = runProgram(source, { input: lettersAtOddPlaces });

      // ASSERT
      expect(outcome.stdout === lettersAtOddPlaces).toBe(true);
    });

    it('knows the folder it was started in', () => {
      // ARRANGE
      const cwd = temporaryFolder();

      // ACT
      const outcome = runProgram('process.stdout.write(host.workingDirectory());', { cwd });

      // ASSERT
      expect(outcome.stdout).toBe(cwd);
    });
  });
});

describe('failure cases', () => {
  describe.each(MACHINES)('%s environment', (_name, ask) => {
    it('hands a child nothing that ties it to the repository of a git hook, nor what the caller leaves out', () => {
      // ARRANGE
      const outer = {
        GIT_DIR: '/outer/.git',
        GIT_WORK_TREE: '/outer',
        GIT_INDEX_FILE: '/outer/index',
        GIT_PREFIX: 'inner/',
        GIT_SHALLOW_FILE: '/outer/shallow',
        GIT_COMMON_DIR: '/outer/.git',
        GIT_OBJECT_DIRECTORY: '/outer/objects',
        GIT_CONFIG_PARAMETERS: "'core.bare=true'",
      };
      const question = { variables: { ...outer, SECRET: 'x', KEPT: 'yes' }, omitted: ['SECRET'] };
      const absent = [...Object.keys(outer), 'SECRET'];

      // ACT
      const { child } = ask(question);

      // ASSERT
      expect(Object.keys(child).filter((name) => absent.includes(name))).toEqual([]);
      expect(child.KEPT).toBe('yes');
    });
  });

  describe('real interrupts', () => {
    it.each(['SIGINT', 'SIGTERM'])('tells the program that %s came, and lets it end the program later', (signal) => {
      // ARRANGE
      const source = `
        const { machine } = host.nodePorts();
        const seen = Promise.withResolvers();
        const stop = machine.onInterrupt(seen.resolve);
        process.kill(process.pid, '${signal}');
        const waiting = setInterval(() => undefined, 1000);
        process.stdout.write(await seen.promise);
        stop();
        process.kill(process.pid, '${signal}');`;

      // ACT
      const outcome = runProgram(source);

      // ASSERT
      expect(outcome).toMatchObject({ stdout: signal, signal });
    });
  });
});

describe('edge cases', () => {
  describe('real folders', () => {
    it.runIf(process.platform === 'linux')('keeps the state in the cache folder that Linux names', () => {
      // ARRANGE
      const variables = { HOME: '/home', XDG_CACHE_HOME: '/cache' };
      const expected = ['/cache/hancrafted', '/home/.config/hancrafted'];

      // ACT
      const folders = foldersIn(variables);

      // ASSERT
      expect(folders).toEqual(expected);
    });

    it('ignores an empty state folder and a relative settings folder', () => {
      // ARRANGE
      const home = temporaryFolder();
      const variables = { HOME: home, HANCRAFTED_STATE_DIRECTORY: '', XDG_CONFIG_HOME: 'relative' };
      const expected = [`${home}/${STATE_BELOW_HOME}`, `${home}/.config/hancrafted`];

      // ACT
      const folders = foldersIn(variables);

      // ASSERT
      expect(folders).toEqual(expected);
    });
  });
});

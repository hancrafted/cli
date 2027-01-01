import { memoryPorts, type MemorySeed, placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Command, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { createVerifyCommand } from '../index.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';

const cwd = '/project' as AbsolutePath;

const pool = grantingPool();

const healthy = {
  '/project/package.json': '{"scripts":{"build":"x"}}',
  '/project/node_modules/.bin/archgate': '#!/bin/sh',
};

function setup(seed: MemorySeed = {}) {
  const ports = memoryPorts({
    files: healthy,
    directories: ['/project/node_modules', '/project/.archgate/adrs'],
    cores: 4,
    ...seed,
  });
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = { out: (text) => out.push(text), err: (text) => err.push(text), readStdin: async () => '' };
  const command: Command = createVerifyCommand({ ...ports, slots: pool });
  return { ports, out, err, run: (argv: string[]) => command.run(argv, io, placeAt(cwd)) };
}

const steps = (ports: ReturnType<typeof memoryPorts>) =>
  ports
    .ran()
    .filter((request) => request.command !== 'git')
    .map((request) => request.command);

const changing = (paths: string[], extraVerifySteps: object[] = []): MemorySeed => ({
  files: {
    ...healthy,
    '/project/harness.config.json': JSON.stringify({
      baseBranch: 'main',
      docsGlobs: ['docs/**/*.md'],
      extraVerifySteps,
    }),
  },
  respond: ({ args }) => ({
    code: 0,
    stdout: args[0] === 'diff' ? paths.join('\n') : 'abc',
    stderr: '',
    milliseconds: 0,
  }),
});

const BUILD_LINKS = { name: 'links', command: 'links', args: [], plans: ['build'], lane: 'docs' };

describe('success cases', () => {
  describe('verify --skippable', () => {
    it.each([
      ['skip', 'a docs-only change', changing(['docs/a.md'])],
      ['run', 'a code change', changing(['docs/a.md', 'src/a.ts'])],
      ['run', 'Markdown outside docsGlobs', changing(['.archgate/adrs/HCODE-003-comments.md'])],
      ['run', 'a branch with no changed path', changing([])],
      ['run', 'a docs-only change when the plan keeps a docs-lane step', changing(['docs/a.md'], [BUILD_LINKS])],
    ])('prints %s for %s and runs no step', async (verdict, _change, seed) => {
      // ARRANGE
      const { ports, out, run } = setup(seed);
      // ACT
      const code = await run(['build', '--skippable']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out.join('')).toBe(`${verdict}\n`);
      expect(steps(ports)).toEqual([]);
    });
  });

  describe('verify command', () => {
    it('describes the plan and runs nothing with --dry-run', async () => {
      // ARRANGE
      const { ports, out, run } = setup();
      // ACT
      const code = await run(['all', '--dry-run']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(out.join('')).toContain('verify:all (with preflight)\n  phase 1: archgate, docs, format\n');
      expect(steps(ports)).toEqual([]);
    });

    it('prints the usage on stdout and exits 0 for --help and -h, beside a plan or alone', async () => {
      // ARRANGE
      const argvs = [['--help'], ['-h'], ['push', '--help']];
      // ACT
      const actual = await Promise.all(
        argvs.map(async (argv) => {
          const { ports, out, err, run } = setup();
          return { code: await run(argv), out: out.join(''), err: err.join(''), ran: ports.ran() };
        }),
      );
      // ASSERT
      for (const { code, out, err, ran } of actual) {
        expect(code).toBe('succeeded');
        expect(out).toContain(
          'usage: hancrafted verify [quick|commit|all|push|static|unit|slow|nightly|build|acceptance|mutation]',
        );
        expect(err).toBe('');
        expect(ran).toEqual([]);
      }
    });

    it('prints the status it was handed with --status and runs nothing', async () => {
      // ARRANGE
      const { ports } = setup();
      const printed: string[] = [];
      const io = { out: (text: string) => printed.push(text), err: () => undefined, readStdin: async () => '' };
      const command = createVerifyCommand({ ...ports, slots: grantingPool() }, { status: () => ['one', 'two'] });
      // ACT
      const code = await command.run(['--status'], io, placeAt('/project' as AbsolutePath));
      // ASSERT
      expect(code).toBe('succeeded');
      expect(printed.join('')).toBe('one\ntwo\n');
      expect(ports.ran()).toEqual([]);
    });

    it('runs the plan after a healthy preflight and exits 0 when every step passes', async () => {
      // ARRANGE
      const { ports, out, run } = setup();
      // ACT
      const code = await run(['all']);
      // ASSERT
      expect(code).toBe('succeeded');
      expect(steps(ports)).toEqual(['archgate']);
      expect(out.join('')).toContain('✔ preflight: node_modules, hooks and links are healthy');
      expect(out.at(-1)).toBe('✔ verify:all: PASS\n');
    });
  });
});

describe('failure cases', () => {
  describe('verify --skippable', () => {
    it('ends as environmentFailed and prints no verdict when git cannot compare the change with the base', async () => {
      // ARRANGE
      const respond: MemorySeed['respond'] = ({ args }) => ({
        code: args[0] === 'diff' ? 128 : 0,
        stdout: 'abc',
        stderr: 'fatal: bad object',
        milliseconds: 0,
      });
      const { out, err, run } = setup({ ...changing(['docs/a.md']), respond });
      // ACT
      const code = await run(['unit', '--skippable']);
      // ASSERT
      expect(code).toBe('environmentFailed');
      expect(out).toEqual([]);
      expect(err.join('')).toContain('fatal: bad object');
    });
  });

  describe('verify command', () => {
    it.each([[['all', '--dry-run']], [['build', '--skippable']]])(
      'ends %j as invalidCall when the config cannot be read, and does not run on the defaults',
      async (argv) => {
        // ARRANGE
        const { err, run } = setup({ directories: ['/project/harness.config.json'] });
        // ACT
        const outcome = await run(argv);
        // ASSERT
        expect(outcome).toBe('invalidCall');
        expect(err.join('')).toContain('harness.config.json: cannot be read (EISDIR)');
      },
    );

    it('exits 2 with the usage for an unknown plan', async () => {
      // ARRANGE
      const { err, run } = setup();
      // ACT
      const code = await run(['deploy']);
      // ASSERT
      expect(code).toBe('invalidCall');
      expect(err.join('')).toContain(
        'usage: hancrafted verify [quick|commit|all|push|static|unit|slow|nightly|build|acceptance|mutation]',
      );
    });

    it('says there is no git repository, not that node_modules is missing, outside a repository', async () => {
      // ARRANGE
      const respond = () => ({ code: 128, stdout: '', stderr: 'fatal: not a git repository', milliseconds: 0 });
      const { ports, err, run } = setup({ directories: [], files: { '/project/package.json': '{}' }, respond });
      // ACT
      const code = await run(['all']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err.join('')).toContain('preflight [not-a-repository]');
      expect(err.join('')).not.toContain('node-modules-missing');
      expect(steps(ports)).toEqual([]);
    });

    it('exits 1 before any step when preflight finds a broken checkout', async () => {
      // ARRANGE
      const { ports, err, run } = setup({ directories: [], files: { '/project/package.json': '{}' } });
      // ACT
      const code = await run(['all']);
      // ASSERT
      expect(code).toBe('answeredNo');
      expect(err.join('')).toContain('preflight [node-modules-missing]');
      expect(steps(ports)).toEqual([]);
    });

    it('exits 1 when a step fails', async () => {
      // ARRANGE
      const respond: MemorySeed['respond'] = (request) => ({
        code: request.command === 'git' ? 1 : 2,
        stdout: '',
        stderr: '',
        milliseconds: 0,
      });
      const { run } = setup({ respond });
      // ACT
      const code = await run(['all']);
      // ASSERT
      expect(code).toBe('answeredNo');
    });

    it('prints the failing archgate rule and file from the readable report, not a JSON line', async () => {
      // ARRANGE
      const report =
        '  x HTEST-002/test-body-aaa Every it body carries markers\n    [error] Test body has no markers (HTEST-002 [test-body-aaa]). src/clamp.test.ts:5\n';
      const respond: MemorySeed['respond'] = (request) => ({
        code: request.command === 'git' ? 0 : 1,
        stdout: report,
        stderr: '',
        milliseconds: 0,
      });
      const { ports, out, err, run } = setup({ respond });
      // ACT
      const code = await run(['all']);
      // ASSERT
      const shown = [...out, ...err].join('');
      expect([code, shown.includes('HTEST-002/test-body-aaa'), shown.includes('src/clamp.test.ts:5')]).toEqual([
        'answeredNo',
        true,
        true,
      ]);
      expect(ports.ran().find((request) => request.command !== 'git')?.args).toContain('console');
    });

    it('reports a malformed config as a failed verify instead of throwing', async () => {
      // ARRANGE
      const files = { ...healthy, '/project/harness.config.json': '{"extraVerifySteps":"no"}' };
      const { err, run } = setup({ files });
      // ACT
      const code = await run(['all']);
      // ASSERT
      expect(code).toBe('invalidCall');
      expect(err.join('')).toContain('✖ verify all: harness.config.json: extraVerifySteps must be a list');
    });

    it('fails loudly, naming the file and the parse error, when the config is not valid JSON', async () => {
      // ARRANGE
      const files = { ...healthy, '/project/harness.config.json': '{"hooks": ["pre-commit"],}' };
      const { ports, err, run } = setup({ files });
      // ACT
      const code = await run(['all']);
      // ASSERT
      expect(code).toBe('invalidCall');
      expect(err.join('')).toMatch(/✖ verify all: harness\.config\.json: not valid JSON \(.+\)/);
      expect(steps(ports)).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('verify command', () => {
    it('reads the refs git feeds a pre-push hook from stdin and skips one that names no commit', async () => {
      // ARRANGE
      const { ports, out } = setup();
      const io: Io = {
        out: (text) => out.push(text),
        err: () => undefined,
        readStdin: async () => 'refs/heads/main a refs/heads/main b\n',
      };
      const command = createVerifyCommand({ ...ports, slots: pool });
      // ACT
      await command.run(['push', '--from-hook', '--dry-run'], io, placeAt(cwd));
      // ASSERT
      expect(out.join('')).toContain('refs/heads/main names no commit');
    });

    it('runs the extra steps the repository config names, in the phase it names', async () => {
      // ARRANGE
      const extra = [{ name: 'spell', command: 'cspell', args: ['.'], plans: ['all'], phase: 3 }];
      const files = { ...healthy, '/project/harness.config.json': JSON.stringify({ extraVerifySteps: extra }) };
      const { ports, run } = setup({ files });
      // ACT
      await run(['all']);
      // ASSERT
      expect(steps(ports)).toEqual(['archgate', 'cspell']);
    });
  });
});

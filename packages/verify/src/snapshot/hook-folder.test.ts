import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createVerifyCommand } from '../index.ts';
import { gitRunner, pushLine } from '../testing/git-repository.impure.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { CONFIG_FILE, ownStep, settingsReader, settingsText } from '../testing/project-settings.testing.ts';

let root: string;
let main: AbsolutePath;
let folder: AbsolutePath;
let state: AbsolutePath;
let log: string;

const testPorts = () => {
  const real = nodePorts();
  return {
    ...real,
    proc: { ...real.proc, which: () => undefined },
    machine: { ...real.machine, stateDirectory: state },
  };
};
const git = (...args: string[]): Promise<string> => gitRunner(testPorts())(main, ...args);
const write = (file: string, text: string): void => {
  mkdirSync(path.dirname(path.join(main, file)), { recursive: true });
  writeFileSync(path.join(main, file), text);
};
const ranIn = (): string[] => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);

async function verify(argv: string[], stdin = ''): Promise<{ code: Outcome; out: string }> {
  const printed: string[] = [];
  const io: Io = { out: (text) => printed.push(text), err: (text) => printed.push(text), readStdin: async () => stdin };
  const readSettings = settingsReader(testPorts().fs, () => folder);
  const command = createVerifyCommand({ ...testPorts(), slots: grantingPool() }, { readSettings });
  const code = await command.run(argv, io, placeAt(folder));
  return { code, out: printed.join('') };
}

const GUARD = 'pwd -P >> "$0"; test ! -e broken.txt && test -e node_modules/dep/index.js';

function configureGuard(): void {
  const runsIn = [
    { plan: 'commit' as const, phase: 1 },
    { plan: 'push' as const, phase: 1 },
  ];
  const guard = ownStep({ command: 'sh', args: ['-c', GUARD, log], runsIn });
  write(`app/${CONFIG_FILE}`, settingsText({ steps: { guard }, documentFiles: ['docs/**'] }));
}

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'harness-folder-')));
  main = path.join(root, 'main') as AbsolutePath;
  folder = path.join(main, 'app') as AbsolutePath;
  state = path.join(root, 'state') as AbsolutePath;
  log = path.join(root, 'ran-in.log');
  mkdirSync(path.join(folder, 'node_modules', 'dep'), { recursive: true });
  await git('init', '--quiet', '--initial-branch=main');
  write('app/node_modules/dep/index.js', 'export {};\n');
  write('.gitignore', 'node_modules/\n');
  write('app/package.json', '{}\n');
  write('package.json', '{"name":"root-package"}\n');
  configureGuard();
  await git('add', '.');
  await git('commit', '--quiet', '-m', 'first');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('verify commit from the pre-commit hook in a folder below the root', () => {
    it("runs the folder's own steps in the folder of the temporary worktree of the staged tree", async () => {
      // ARRANGE
      write('app/change.txt', 'staged\n');
      await git('add', 'app/change.txt');
      // ACT
      const hook = await verify(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(ranIn()).toEqual([expect.stringMatching(new RegExp(`${path.join(state, 'verify-worktrees')}/.+/app$`))]);
    });

    it('reads the document files of the folder against paths inside the folder for a staged change', async () => {
      // ARRANGE
      write('app/docs/guide.txt', 'staged\n');
      await git('add', 'app/docs/guide.txt');
      // ACT
      const hook = await verify(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(hook.out).toContain('docs-only change');
      expect(ranIn()).toEqual([]);
    });
  });
  describe('verify push from the pre-push hook in a folder below the root', () => {
    it("runs the folder's own steps in the folder of the temporary worktree of the pushed commit", async () => {
      // ARRANGE
      const head = await git('rev-parse', 'HEAD');
      // ACT
      const hook = await verify(['push', '--from-hook'], pushLine(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(ranIn()).toEqual([expect.stringMatching(new RegExp(`${path.join(state, 'verify-worktrees')}/.+/app$`))]);
    });

    it('reads the document files of the folder against paths inside the folder for the pushed commits since the base', async () => {
      // ARRANGE
      await git('checkout', '--quiet', '-b', 'feature');
      write('app/docs/guide.txt', 'committed\n');
      await git('add', 'app/docs/guide.txt');
      await git('commit', '--quiet', '-m', 'docs');
      const head = await git('rev-parse', 'HEAD');
      // ACT
      const hook = await verify(['push', '--from-hook'], pushLine(head, 'refs/heads/feature'));
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(hook.out).toContain('docs-only change');
      expect(ranIn()).toEqual([]);
    });

    it('finds the hooks a relative core.hooksPath names from the root of the repository', async () => {
      // ARRANGE
      write('app/.husky/pre-push', 'true\n');
      mkdirSync(path.join(folder, '.husky', '_'), { recursive: true });
      write(`app/${CONFIG_FILE}`, settingsText({ requiredHooks: ['pre-push'] }));
      await git('add', '.');
      await git('commit', '--quiet', '-m', 'hooks');
      await git('config', 'core.hooksPath', 'app/.husky/_');
      const head = await git('rev-parse', 'HEAD');
      // ACT
      const hook = await verify(['push', '--from-hook'], pushLine(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.out).toContain('✔ preflight');
      expect(hook.code).toBe('succeeded');
    });
  });
});

describe('failure cases', () => {
  describe('verify commit from the pre-commit hook in a folder below the root', () => {
    it('refuses the commit when the staged tree of the folder fails a step', async () => {
      // ARRANGE
      write('app/broken.txt', 'staged\n');
      await git('add', 'app/broken.txt');
      // ACT
      const hook = await verify(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('answeredNo');
      expect(hook.out).toContain('guard');
    });
  });

  describe('verify push from the pre-push hook in a folder below the root', () => {
    it('refuses the push when the pushed commit fails a step', async () => {
      // ARRANGE
      write('app/broken.txt', 'committed\n');
      await git('add', 'app/broken.txt');
      await git('commit', '--quiet', '-m', 'broken');
      const head = await git('rev-parse', 'HEAD');
      // ACT
      const hook = await verify(['push', '--from-hook'], pushLine(head, 'refs/heads/main'));
      // ASSERT
      expect(hook.code).toBe('answeredNo');
    });
  });
});

describe('edge cases', () => {
  describe('verify commit from the pre-commit hook at the root of the repository', () => {
    it('keeps running the steps at the root of the temporary worktree', async () => {
      // ARRANGE
      write(CONFIG_FILE, readFileSync(path.join(folder, CONFIG_FILE), 'utf8'));
      write('node_modules/dep/index.js', 'export {};\n');
      await git('add', '.');
      await git('commit', '--quiet', '-m', 'root config');
      write('change.txt', 'staged\n');
      await git('add', 'change.txt');
      folder = main;
      // ACT
      const hook = await verify(['commit', '--from-hook']);
      // ASSERT
      expect(hook.code).toBe('succeeded');
      expect(ranIn()).toEqual([expect.stringMatching(/verify-worktrees\/[^/]+$/)]);
    });
  });
});

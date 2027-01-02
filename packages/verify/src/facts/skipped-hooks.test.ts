import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { nodePorts } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createVerifyCommand } from '../index.ts';
import { gitRunner } from '../testing/git-repository.impure.ts';
import { grantingPool } from '../testing/granting-pool.impure.ts';
import { CONFIG_FILE, settingsReader } from '../testing/project-settings.testing.ts';

const MARKER_TEXT = (hook: string, tool: string, command: string): string =>
  `hook=${hook}\ntool=${tool}\ncommand=${command}\nskipped_at=2026-12-18T09:00:00Z\nhead=abc123\n`;

let root: string;
let main: AbsolutePath;

const ports = () => {
  const real = nodePorts();
  return {
    ...real,
    proc: { ...real.proc, which: () => undefined },
    machine: { ...real.machine, stateDirectory: path.join(root, 'state') as AbsolutePath },
  };
};
const git = (cwd: string, ...args: string[]): Promise<string> => gitRunner(ports())(cwd, ...args);

function plant(gitDirectory: string, hook: string, text: string): void {
  const file = path.join(gitDirectory, 'hancrafted', 'skipped', hook);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

async function verify(argv: string[], cwd: AbsolutePath = main): Promise<{ code: Outcome; out: string; err: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = { out: (text) => out.push(text), err: (text) => err.push(text), readStdin: async () => '' };
  const readSettings = settingsReader(ports().fs, () => cwd);
  const command = createVerifyCommand({ ...ports(), slots: grantingPool() }, { readSettings });
  const code = await command.run(argv, io, placeAt(cwd));
  return { code, out: out.join(''), err: err.join('') };
}

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'skipped-warning-')));
  main = path.join(root, 'main') as AbsolutePath;
  mkdirSync(main);
  await git(main, 'init', '--quiet', '--initial-branch=main');
  writeFileSync(path.join(main, 'package.json'), '{}\n');
  await git(main, 'add', '.');
  await git(main, 'commit', '--quiet', '-m', 'first');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('verify with a pre-commit marker present', () => {
    it.each([['commit'], ['push'], ['all']])(
      'warns on stderr for the %s plan and keeps its exit code',
      async (plan) => {
        // ARRANGE
        const without = await verify([plan, '--dry-run']);
        plant(
          path.join(main, '.git'),
          'pre-commit',
          MARKER_TEXT('pre-commit', 'hancrafted', 'hancrafted verify commit --from-hook'),
        );
        // ACT
        const withMarker = await verify([plan, '--dry-run']);
        // ASSERT
        expect(withMarker.code).toBe(without.code);
        expect(withMarker.err).toContain(
          `warning: the pre-commit hook skipped hancrafted verify commit --from-hook on 2026-12-18T09:00:00Z because hancrafted was not installed, so commits since abc123 went unchecked; the next commit with hancrafted installed clears it, or delete ${path.join(main, '.git', 'hancrafted', 'skipped', 'pre-commit')}`,
        );
        expect(withMarker.out).toBe(without.out);
      },
    );

    it('warns once per marker, naming each hook', async () => {
      // ARRANGE
      plant(
        path.join(main, '.git'),
        'pre-commit',
        MARKER_TEXT('pre-commit', 'lint-staged', 'node_modules/.bin/lint-staged'),
      );
      plant(
        path.join(main, '.git'),
        'pre-push',
        MARKER_TEXT('pre-push', 'hancrafted', 'hancrafted verify push --from-hook'),
      );
      // ACT
      const run = await verify(['commit', '--dry-run']);
      // ASSERT
      expect(run.err.match(/^warning: /gm)).toHaveLength(2);
      expect(run.err).toContain('the pre-push hook skipped hancrafted verify push --from-hook');
      expect(run.err).toContain('the next push with hancrafted installed clears it');
    });

    it('warns from a subfolder of the repository', async () => {
      // ARRANGE
      mkdirSync(path.join(main, 'app'));
      plant(path.join(main, '.git'), 'pre-commit', MARKER_TEXT('pre-commit', 'hancrafted', 'c'));
      // ACT
      const run = await verify(['commit', '--dry-run'], path.join(main, 'app') as AbsolutePath);
      // ASSERT
      expect(run.err).toContain('warning: the pre-commit hook skipped c');
    });

    it("warns from a linked worktree for that worktree's marker only", async () => {
      // ARRANGE
      const linked = path.join(root, 'linked') as AbsolutePath;
      await git(main, 'worktree', 'add', '--quiet', '-b', 'side', linked);
      plant(path.join(main, '.git'), 'pre-commit', MARKER_TEXT('pre-commit', 'hancrafted', 'main-only'));
      plant(
        path.join(main, '.git', 'worktrees', 'linked'),
        'pre-push',
        MARKER_TEXT('pre-push', 'hancrafted', 'linked-only'),
      );
      // ACT
      const run = await verify(['commit', '--dry-run'], linked);
      // ASSERT
      expect(run.err).toContain('linked-only');
      expect(run.err).not.toContain('main-only');
    });
  });
});

describe('failure cases', () => {
  describe('verify with a marker present', () => {
    it('keeps a failing exit code failing and still warns', async () => {
      // ARRANGE
      writeFileSync(path.join(main, CONFIG_FILE), '{ not json');
      plant(path.join(main, '.git'), 'pre-commit', MARKER_TEXT('pre-commit', 'hancrafted', 'c'));
      // ACT
      const run = await verify(['commit', '--dry-run']);
      // ASSERT
      expect(run.code).toBe('invalidCall');
      expect(run.err).toContain('warning: the pre-commit hook skipped c');
    });
  });
});

describe('edge cases', () => {
  describe.each([['a directory'], ['an unreadable file']])('verify with the marker as %s', (shape) => {
    it('warns naming the hook and the path, and keeps the exit code', async () => {
      // ARRANGE
      const without = await verify(['commit', '--dry-run']);
      const file = path.join(main, '.git', 'hancrafted', 'skipped', 'pre-push');
      if (shape === 'a directory') mkdirSync(file, { recursive: true });
      else {
        plant(path.join(main, '.git'), 'pre-push', 'x');
        chmodSync(file, 0o000);
      }
      // ACT
      const run = await verify(['commit', '--dry-run']);
      // ASSERT
      expect(run.code).toBe(without.code);
      expect(run.err).toContain(`warning: the pre-push hook left a marker at ${file} that could not be read (`);
      expect(run.err).toContain('); delete it');
    });
  });

  describe('verify with a marker that is malformed', () => {
    it('still warns, naming what is unknown', async () => {
      // ARRANGE
      plant(path.join(main, '.git'), 'pre-commit', 'garbage\n');
      // ACT
      const run = await verify(['commit', '--dry-run']);
      // ASSERT
      expect(run.err).toContain('warning: the pre-commit hook skipped');
      expect(run.err).toContain('unknown');
    });
  });

  describe('verify with no marker', () => {
    it('prints no warning', async () => {
      // ARRANGE
      const nothing = 'warning: the';
      // ACT
      const run = await verify(['commit', '--dry-run']);
      // ASSERT
      expect(run.err).not.toContain(nothing);
    });
  });

  describe('verify outside a git repository', () => {
    it('prints no warning and does not read anything', async () => {
      // ARRANGE
      const outside = path.join(root, 'outside') as AbsolutePath;
      mkdirSync(outside);
      // ACT
      const run = await verify(['commit', '--dry-run'], outside);
      // ASSERT
      expect(run.err).not.toContain('warning: the');
    });
  });

  describe('verify twice with a marker present', () => {
    it('leaves the marker in place', async () => {
      // ARRANGE
      const file = path.join(main, '.git', 'hancrafted', 'skipped', 'pre-commit');
      plant(path.join(main, '.git'), 'pre-commit', MARKER_TEXT('pre-commit', 'hancrafted', 'c'));
      await verify(['commit', '--dry-run']);
      // ACT
      const second = await verify(['commit', '--dry-run']);
      // ASSERT
      expect(second.err).toContain(file);
    });
  });
});

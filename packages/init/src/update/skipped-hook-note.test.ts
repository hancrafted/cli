import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, Outcome, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { configText, setupAt } from '../config/project-setup.testing.ts';
import type { Choices } from '../config/project-setup.types.ts';
import { createUpdateCommand } from '../index.ts';
import { SILENT } from '../testing.ts';

const REAL = nodePorts(treeAssets(sourceTreeRoot()));
const PACKAGE_JSON = {
  name: 'adopter',
  private: true,
  type: 'module',
  devDependencies: { husky: '^9.1.7', 'lint-staged': '^16.0.0', typescript: '^5.9.0' },
  scripts: { prepare: 'husky' },
};
const VERIFY_SETUP = { integrations: ['husky', 'verify'], hooks: ['pre-commit', 'pre-push'] } as const;
const LINT_STAGED_SETUP = { integrations: ['husky', 'oxlint'], hooks: ['pre-commit'] } as const;

interface Answer {
  code: Outcome;
  out: string;
}

let root: string;
let repo: string;

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    env: Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
}

async function update(cwd: string, argv: string[]): Promise<Answer> {
  const run = async (request: ProcessRequest) =>
    request.command === 'git' ? REAL.proc.run(request) : { ...SILENT, code: 0 };
  let out = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (out += text), readStdin: async () => '' };
  const ports = { ...REAL, proc: { ...REAL.proc, run } };
  const code = await createUpdateCommand(ports, setupAt(ports, cwd, '9.9.9')).run(
    argv,
    io,
    placeAt(cwd as AbsolutePath),
  );
  return { code, out };
}

async function adopter(setup: Choices): Promise<string> {
  writeFileSync(join(repo, 'package.json'), `${JSON.stringify(PACKAGE_JSON, null, 2)}\n`);
  const config = configText({ lintRules: [], ...setup });
  writeFileSync(join(repo, 'hancrafted.config.yaml'), config);
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', 'base');
  const adopted = await update(repo, ['--adopt', '--force']);
  if (adopted.code !== 'succeeded') throw new Error(`adopt exited ${adopted.code}: ${adopted.out}`);
  rmSync(join(repo, '.husky', '_'), { recursive: true, force: true });
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', 'adopt');
  return repo;
}

const markerFile = (hook: string): string => join(repo, '.git', 'hancrafted', 'skipped', hook);

function plant(hook: string, tool: string, command: string): void {
  mkdirSync(join(repo, '.git', 'hancrafted', 'skipped'), { recursive: true });
  writeFileSync(
    markerFile(hook),
    `hook=${hook}\ntool=${tool}\ncommand=${command}\nskipped_at=2026-12-18T09:00:00Z\nhead=abc123\n`,
  );
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'skipped-note-')));
  repo = join(root, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '--quiet', '-b', 'main');
  writeFileSync(join(repo, 'README.md'), 'repo\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  describe('update --check on an adopter with a skipped-hook marker', () => {
    it('prints a note naming the hook and how to clear it, and exits 0 when nothing else differs', async () => {
      // ARRANGE
      const cwd = await adopter(VERIFY_SETUP);
      const clean = await update(cwd, ['--check']);
      plant('pre-commit', 'hancrafted', 'hancrafted verify commit --from-hook');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(clean.code).toBe('succeeded');
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(
        `note: the pre-commit hook skipped hancrafted verify commit --from-hook on 2026-12-18T09:00:00Z because hancrafted was not installed, so commits since abc123 went unchecked; the next commit with hancrafted installed clears it, or delete ${markerFile('pre-commit')}`,
      );
    });

    it('prints a note per marker', async () => {
      // ARRANGE
      const cwd = await adopter(VERIFY_SETUP);
      plant('pre-commit', 'hancrafted', 'hancrafted verify commit --from-hook');
      plant('pre-push', 'hancrafted', 'hancrafted verify push --from-hook');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.out.match(/^note: the pre-(commit|push) hook skipped/gm)).toHaveLength(2);
    });
  });

  describe('update on an adopter with a skipped-hook marker', () => {
    it('prints the note, exits 0 and leaves the marker for a hook run to clear', async () => {
      // ARRANGE
      const cwd = await adopter(VERIFY_SETUP);
      plant('pre-commit', 'hancrafted', 'hancrafted verify commit --from-hook');
      // ACT
      const outcome = await update(cwd, []);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('note: the pre-commit hook skipped');
      expect(existsSync(markerFile('pre-commit'))).toBe(true);
    });
  });

  describe('update --check on a lint-staged only adopter with a marker', () => {
    it('prints the note naming lint-staged and exits 0', async () => {
      // ARRANGE
      const cwd = await adopter(LINT_STAGED_SETUP);
      plant('pre-commit', 'lint-staged', 'node_modules/.bin/lint-staged');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('because lint-staged was not installed');
    });
  });
});

describe('failure cases', () => {
  describe('update --check with a marker and real drift', () => {
    it('still exits 1, as it does without the marker, and prints the note', async () => {
      // ARRANGE
      const cwd = await adopter(VERIFY_SETUP);
      rmSync(join(cwd, '.husky', 'pre-push'));
      const without = await update(cwd, ['--check']);
      plant('pre-commit', 'hancrafted', 'hancrafted verify commit --from-hook');
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(without.code).toBe('answeredNo');
      expect(outcome.code).toBe(without.code);
      expect(outcome.out).toContain('note: the pre-commit hook skipped');
    });
  });
});

describe('edge cases', () => {
  describe.each(['update --check', 'update'])('%s with a marker that is a directory', (command) => {
    it('notes the unreadable marker and keeps the exit code', async () => {
      // ARRANGE
      const cwd = await adopter(VERIFY_SETUP);
      mkdirSync(markerFile('pre-push'), { recursive: true });
      // ACT
      const outcome = await update(cwd, command === 'update' ? [] : ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(
        `note: the pre-push hook left a marker at ${markerFile('pre-push')} that could not be read (EISDIR); delete it`,
      );
    });
  });

  describe('update --check with no marker', () => {
    it('prints no skipped-hook note', async () => {
      // ARRANGE
      const cwd = await adopter(VERIFY_SETUP);
      // ACT
      const outcome = await update(cwd, ['--check']);
      // ASSERT
      expect(outcome.out).not.toContain('hook skipped');
    });
  });

  describe('update --adopt on a repository with a marker', () => {
    it('prints the note and exits 0', async () => {
      // ARRANGE
      writeFileSync(join(repo, 'package.json'), `${JSON.stringify(PACKAGE_JSON, null, 2)}\n`);
      writeFileSync(join(repo, 'hancrafted.config.yaml'), configText({ lintRules: [], ...VERIFY_SETUP }));
      git(repo, 'add', '-A');
      git(repo, 'commit', '--quiet', '-m', 'base');
      plant('pre-commit', 'hancrafted', 'hancrafted verify commit --from-hook');
      // ACT
      const outcome = await update(repo, ['--adopt', '--force']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('note: the pre-commit hook skipped');
    });
  });
});

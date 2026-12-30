import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('./home.sh', import.meta.url));
const HOME = 'docs/agents/skill-home/to-mental-model';
const AUTHOR = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];

function run(command: string, args: string[], cwd: string): { code: number; stdout: string; stderr: string } {
  const inherited = Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'));
  const env = { ...Object.fromEntries(inherited), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' };
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8' });
  return { code: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
}

const runHome = (cwd: string) => run('bash', [SCRIPT], cwd);
const folder = (): string => realpathSync(mkdtempSync(join(tmpdir(), 'to-mental-model-')));

function repo(): string {
  const main = join(folder(), 'main checkout');
  mkdirSync(main);
  run('git', ['init', '--quiet'], main);
  run('git', [...AUTHOR, 'commit', '--quiet', '--allow-empty', '-m', 'start'], main);
  return main;
}

function write(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

describe('success cases', () => {
  it('sets up the home when AGENTS.md is missing', () => {
    // ARRANGE
    const main = repo();
    const expected = /^ {2}by: to-mental-model@\d+\.\d+\.\d+\n {2}at: \d{4}-\d{2}-\d{2}$/m;
    // ACT
    const result = runHome(main);
    // ASSERT
    expect(result.code).toBe(0);
    expect(result.stdout).toContain(`Wrote: ${join(main, HOME, 'AGENTS.md')}`);
    expect(readFileSync(join(main, HOME, 'AGENTS.md'), 'utf8')).toMatch(expected);
  });

  it('keeps the profile out of git', () => {
    // ARRANGE
    const main = repo();
    runHome(main);
    write(join(main, HOME, 'local/profile.md'), 'mine\n');
    const expected = `?? ${HOME}/AGENTS.md\n`;
    // ACT
    const status = run('git', ['status', '--short', '--untracked-files=all'], main);
    // ASSERT
    expect(status.stdout).toBe(expected);
  });

  it('gives a linked worktree the profile of the main checkout', () => {
    // ARRANGE
    const main = repo();
    const worktree = join(dirname(main), 'linked worktree');
    run('git', ['worktree', 'add', '--quiet', '--detach', worktree], main);
    write(join(main, HOME, 'local/profile.md'), 'mine\n');
    const expected = `Profile: ${join(main, HOME, 'local/profile.md')}\n`;
    // ACT
    const result = runHome(worktree);
    // ASSERT
    expect(result.stdout).toContain(expected);
    expect(existsSync(join(worktree, HOME, 'AGENTS.md'))).toBe(true);
    expect(existsSync(join(worktree, HOME, 'local'))).toBe(false);
  });
});

describe('edge cases', () => {
  it('writes nothing on a second run', () => {
    // ARRANGE
    const main = repo();
    runHome(main);
    const expected = `Profile: ${join(main, HOME, 'local/profile.md')} (none yet)\n`;
    // ACT
    const result = runHome(main);
    // ASSERT
    expect(result.stdout).toBe(expected);
  });

  it('updates only the version and date of an older home', () => {
    // ARRANGE
    const main = repo();
    const contract = join(main, HOME, 'AGENTS.md');
    write(contract, '---\ngenerated:\n  by: to-mental-model@0.0.1\n  at: 2020-01-01\n---\n\nOwn words.\n');
    const expected =
      /^---\ngenerated:\n {2}by: to-mental-model@(?!0\.0\.1).+\n {2}at: (?!2020).+\n---\n\nOwn words\.\n$/;
    // ACT
    const result = runHome(main);
    // ASSERT
    expect(result.stdout).toContain(`Wrote: ${contract}`);
    expect(readFileSync(contract, 'utf8')).toMatch(expected);
  });
});

describe('failure cases', () => {
  it('writes nothing outside a git repository', () => {
    // ARRANGE
    const dir = folder();
    const expected = 'Not in a git repository';
    // ACT
    const result = runHome(dir);
    // ASSERT
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(expected);
    expect(existsSync(join(dir, 'docs'))).toBe(false);
  });
});

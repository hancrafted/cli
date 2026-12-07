import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REFINE_SCRIPTS = fileURLToPath(new URL('../skills/refine/scripts', import.meta.url));

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

const AUTHOR = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

function hermeticEnv(): NodeJS.ProcessEnv {
  const inherited = Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'));
  return { ...Object.fromEntries(inherited), ...AUTHOR };
}

export function runBash(script: string, args: string[], cwd: string): RunResult {
  const result = spawnSync('bash', [join(REFINE_SCRIPTS, script), ...args], {
    cwd,
    env: hermeticEnv(),
    encoding: 'utf8',
  });
  return { code: result.status ?? -1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

export function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, { cwd, env: hermeticEnv(), encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

export function makeDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), `refine-${prefix}-`));
}

export function writeTree(root: string, files: Record<string, string>): void {
  for (const [relative, content] of Object.entries(files)) {
    const target = join(root, relative);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

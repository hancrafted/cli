import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { onTestFinished } from 'vitest';

export const REPOSITORY = process.cwd();

export const CONFIG_FILE = 'harness.config.json';
export const MARKDOWN_CONFIG_FILE = 'markdown-harness.config.yaml';

const ENTRY_POINT = join(REPOSITORY, 'packages/cli/src/main.ts');
const HANG_LIMIT = { timeout: 110_000, killSignal: 'SIGKILL' } as const;
const NO_BACKGROUND_WORK = '[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n';
const PASSED_ON = /^(?:PATH|TMPDIR|TEMP|TMP|SHELL|USER|LOGNAME|TERM|SYSTEMROOT|COMSPEC|PATHEXT)$/i;

export type Variables = Readonly<Record<string, string>>;

export interface Invocation {
  readonly cwd: string;
  readonly env?: Variables;
  readonly input?: string;
}

export interface Outcome {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export function commandLine(...args: readonly string[]): [string, string[]] {
  const { ACCEPTANCE_BINARY: binary } = process.env;
  return binary === undefined ? [process.execPath, [ENTRY_POINT, ...args]] : [binary, [...args]];
}

export function temporaryFolder(): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'hancrafted-acceptance-')));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

export function isolatedEnvironment(extra: Variables = {}): Record<string, string | undefined> {
  const home = temporaryFolder();
  const gitSettings = join(home, '.gitconfig');
  writeFileSync(gitSettings, NO_BACKGROUND_WORK);
  const inherited = Object.entries(process.env).filter(([name]) => PASSED_ON.test(name));
  return {
    ...Object.fromEntries(inherited),
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: join(home, '.config'),
    XDG_CACHE_HOME: join(home, '.cache'),
    HANCRAFTED_STATE_DIRECTORY: join(home, 'state'),
    GIT_CONFIG_GLOBAL: gitSettings,
    GIT_CONFIG_NOSYSTEM: '1',
    ...extra,
  };
}

export function writeFiles(folder: string, files: Readonly<Record<string, string>>): void {
  for (const [path, text] of Object.entries(files)) {
    const target = join(folder, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

export function runHancrafted(args: readonly string[], { cwd, env, input }: Invocation): Outcome {
  const [command, line] = commandLine(...args);
  const result = spawnSync(command, line, {
    cwd,
    env: isolatedEnvironment(env),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    ...HANG_LIMIT,
    ...(input === undefined ? {} : { input }),
  });
  if (result.error !== undefined) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

export function git(cwd: string, ...args: readonly string[]): string {
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com'];
  const result = spawnSync('git', [...identity, ...args], {
    cwd,
    env: isolatedEnvironment(),
    encoding: 'utf8',
    ...HANG_LIMIT,
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} exited ${result.status}: ${result.stderr}`);
  return result.stdout.trim();
}

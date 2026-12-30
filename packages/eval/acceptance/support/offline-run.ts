import { execFile, spawnSync } from 'node:child_process';
import { chmodSync, readdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';
import {
  commandLine,
  temporaryFolder,
  writeFiles,
  type Outcome,
  type Variables,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

export const OPT_IN = 'EVALS_LIVE=1';

const COMMAND = 'eval';
const REAL_AGENTS = ['claude', 'copilot', 'codex', 'agy'];
const DECOY = '#!/bin/bash\necho "$0" >> "$0.started"\nexit 1\n';
const REFUSING_ADDRESS = 'http://127.0.0.1:9';
const LOOPBACK = '127.0.0.1,localhost';
const LIMITS = { timeout: 110_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024 } as const;

export interface AgentChoice {
  readonly claude?: string;
  readonly copilot?: string;
  readonly judge?: 'claude' | 'copilot';
  readonly optedIn?: boolean;
}

export interface EvalCall {
  readonly args: readonly string[];
  readonly cwd: string;
  readonly programs: string;
  readonly agents?: AgentChoice;
}

export function writeProgram(path: string, script: string): string {
  writeFiles('/', { [path]: script });
  chmodSync(path, 0o755);
  return path;
}

export function programFolder(): string {
  const folder = temporaryFolder();
  symlinkSync(process.execPath, join(folder, 'node'));
  for (const name of REAL_AGENTS) writeProgram(join(folder, name), DECOY);
  return folder;
}

export const startedDecoys = (programs: string): string[] =>
  readdirSync(programs)
    .filter((name) => name.endsWith('.started'))
    .map((name) => name.replace('.started', ''));

const agentVariables = ({ claude = '', copilot = '', judge = 'claude', optedIn = false }: AgentChoice): Variables => ({
  EVALS_CLAUDE_BIN: claude,
  EVALS_COPILOT_BIN: copilot,
  EVALS_JUDGE_AGENT: judge,
  EVALS_LIVE: optedIn ? '1' : '',
});

const NO_NETWORK: Variables = {
  HTTP_PROXY: REFUSING_ADDRESS,
  HTTPS_PROXY: REFUSING_ADDRESS,
  http_proxy: REFUSING_ADDRESS,
  https_proxy: REFUSING_ADDRESS,
  ALL_PROXY: REFUSING_ADDRESS,
  NO_PROXY: LOOPBACK,
  no_proxy: LOOPBACK,
  NODE_USE_ENV_PROXY: '1',
  OPENAI_BASE_URL: REFUSING_ADDRESS,
  OPENAI_API_BASE_URL: REFUSING_ADDRESS,
  ANTHROPIC_BASE_URL: REFUSING_ADDRESS,
};

function offlineEnvironment({ programs, agents = {} }: EvalCall): Variables {
  const home = temporaryFolder();
  return {
    PATH: [programs, '/usr/bin', '/bin'].join(delimiter),
    TMPDIR: tmpdir(),
    HOME: home,
    XDG_CONFIG_HOME: join(home, '.config'),
    XDG_CACHE_HOME: join(home, '.cache'),
    HANCRAFTED_STATE_DIRECTORY: join(home, 'state'),
    GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    ...NO_NETWORK,
    ...agentVariables(agents),
  };
}

export function runOffline(call: EvalCall): Outcome {
  const [command, line] = commandLine(COMMAND, ...call.args);
  const env = offlineEnvironment(call);
  const { error, status, stdout, stderr } = spawnSync(command, line, {
    cwd: call.cwd,
    env,
    encoding: 'utf8',
    ...LIMITS,
  });
  if (error !== undefined) throw error;
  return { status, stdout, stderr };
}

export async function runThroughProxy(call: EvalCall, proxy: string): Promise<string> {
  const [command, line] = commandLine(COMMAND, ...call.args);
  const env = { ...offlineEnvironment(call), HTTP_PROXY: proxy, http_proxy: proxy, NO_PROXY: '', no_proxy: '' };
  const { stdout } = await promisify(execFile)(command, line, { cwd: call.cwd, env, ...LIMITS });
  return stdout;
}

import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { temporaryFolder, type Variables } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';

const LIMIT_MILLISECONDS = 20_000;

const HOST = pathToFileURL(createRequire(import.meta.url).resolve('@hancrafted/host')).href;

export interface ProgramRun {
  readonly cwd?: string;
  readonly env?: Variables;
  readonly input?: string;
}

export interface ProgramOutcome {
  readonly file: string;
  readonly status: number | null;
  readonly signal: string | null;
  readonly stdout: string;
  readonly stderr: string;
}

export function runProgram(source: string, { cwd, env = {}, input = '' }: ProgramRun = {}): ProgramOutcome {
  const folder = temporaryFolder();
  const file = join(folder, 'program.mjs');
  writeFileSync(file, `const host = await import(${JSON.stringify(HOST)});\n${source}\n`);
  const { error, status, signal, stdout, stderr } = spawnSync(process.execPath, [file], {
    cwd: cwd ?? folder,
    env: { PATH: process.env.PATH, ...env },
    input,
    encoding: 'utf8',
    timeout: LIMIT_MILLISECONDS,
    killSignal: 'SIGKILL',
  });
  if (error !== undefined) throw error;
  return { file, status, signal, stdout, stderr };
}

export function machineIn(env: Variables, expression: string): unknown {
  const { stdout, stderr } = runProgram(
    `const { machine } = host.nodePorts();\nprocess.stdout.write(JSON.stringify(${expression}));`,
    { env },
  );
  if (stdout === '') throw new Error(`the program answered nothing: ${stderr}`);
  return JSON.parse(stdout);
}

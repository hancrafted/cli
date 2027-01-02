import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { vi } from 'vitest';
import { SYSTEM_TOOLS } from '../../../../tooling/acceptance/cases.ts';
import {
  commandLine,
  git,
  isolatedEnvironment,
  temporaryFolder,
  writeFiles,
} from '../../../../tooling/acceptance/hancrafted.ts';

const WAIT = { timeout: 60_000, interval: 50 };

const BUNDLE = [
  'if [ -e busy ]; then touch overlap; fi',
  'touch busy',
  'echo done > bundle.js',
  'until [ -e go ]; do sleep 0.1; done',
  'rm -f busy',
].join('; ');

export function projectWhoseCheckWaitsForTheFileGo(): string {
  const project = temporaryFolder();
  const runsIn = [{ plan: 'build', phase: 1 }];
  const bundle = { command: 'sh', args: ['-c', BUNDLE], lane: 'code', runsIn, outputFiles: ['bundle.js'] };
  git(project, 'init', '--quiet');
  writeFiles(project, { 'hancrafted.config.yaml': `${JSON.stringify({ verify: { steps: { bundle } } })}\n` });
  return project;
}

function startBuild(project: string, env: Record<string, string | undefined>) {
  const [program, args] = commandLine('verify', 'build');
  const run = spawn(program, args, { cwd: project, env, timeout: 90_000, stdio: ['ignore', 'pipe', 'inherit'] });
  const seen = { text: '' };
  run.stdout.setEncoding('utf8').on('data', (text: string) => {
    seen.text += text;
  });
  return { seen, exit: new Promise<number | null>((settle) => void run.on('close', settle)) };
}

export async function secondRunStartsDuringTheFirst(project: string): Promise<(number | null)[]> {
  const env = isolatedEnvironment({ PATH: SYSTEM_TOOLS });
  const has = (file: string): boolean => existsSync(join(project, file));
  const first = startBuild(project, env);
  await vi.waitUntil(() => has('busy'), WAIT);
  const second = startBuild(project, env);
  await vi.waitUntil(() => second.seen.text.includes('waiting') || has('overlap'), WAIT);
  writeFiles(project, { go: '' });
  return Promise.all([first.exit, second.exit]);
}

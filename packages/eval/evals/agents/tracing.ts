import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { withoutGitVariables } from '../core/git-environment.ts';

const run = promisify(execFile);

export async function claudeTraceArgs(script: string, root: string): Promise<string[]> {
  const { stdout } = await run('bash', [script, 'claude-settings'], { env: withoutGitVariables(process.env) });
  const settings = path.join(root, '.eval', 'tracing.json');
  await mkdir(path.dirname(settings), { recursive: true });
  await writeFile(settings, stdout);
  return ['--settings', settings];
}

export async function copilotTraceArgs(script: string, root: string): Promise<string[]> {
  await run('bash', [script, 'copilot-hooks', root], { env: withoutGitVariables(process.env) });
  return [];
}

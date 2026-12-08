import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import type { Ask } from '../../core/index.ts';

const TIMEOUT_MILLISECONDS = 3 * 60_000;

/** The LLM judge: one tool-less `claude -p` call from a scratch folder, no tracing, no tools. */
export const askClaude: Ask = (prompt) =>
  new Promise((resolve, reject) => {
    const environment = { ...process.env, CLAUDECODE: undefined, EVAL_RUN_ATTRIBUTES: undefined };
    const child = spawn(
      process.env.EVALS_CLAUDE_BIN ?? 'claude',
      ['-p', prompt, '--tools', '', '--model', 'sonnet', '--no-session-persistence', '--setting-sources', 'local'],
      { cwd: tmpdir(), env: environment, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    const timer = setTimeout(() => child.kill('SIGTERM'), TIMEOUT_MILLISECONDS);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`judge exited ${code}: ${stderr.trim().slice(0, 200)}`));
    });
  });

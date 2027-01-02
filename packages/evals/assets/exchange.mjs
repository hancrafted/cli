import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url), 'utf8'));

const failure = (message) => ({ error: message });

function answerOf(code, stdout, stderr) {
  if (code !== 0) return failure(`evals ${stderr.trim() || `exited with ${code}`}`);
  try {
    return JSON.parse(stdout);
  } catch {
    return failure(`evals answered with text that is not JSON: ${stdout.slice(0, 200)}`);
  }
}

export function exchange(subcommand, payload) {
  return new Promise((resolve) => {
    const [command, ...args] = run.self;
    const config = run.namedConfig === undefined ? [] : ['--config', run.namedConfig];
    const child = spawn(command, [...args, 'evals', subcommand, ...config], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', (error) => resolve(failure(`cannot start ${command}: ${error.message}`)));
    child.on('close', (code) => resolve(answerOf(code, stdout, stderr)));
    child.stdin.end(JSON.stringify(payload));
  });
}

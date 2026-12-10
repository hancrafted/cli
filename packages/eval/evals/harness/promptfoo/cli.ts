import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileTraceStore } from '../traces/file-trace-store.ts';
import { parseArgs, resultsFolder } from './cli-args.pure.ts';
import { spansFromOutput } from './spans.pure.ts';

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** What the provider reads from its environment: where the repo and the skill's eval folder are, the skill's commit and the run id. */
function runEnvironment(
  paths: { repoRoot: string; skillFolder: string },
  sha: string,
  runId: string,
): NodeJS.ProcessEnv {
  const { repoRoot, skillFolder } = paths;
  return {
    ...process.env,
    PROMPTFOO_CONFIG_DIR: path.join(repoRoot, 'evals/.promptfoo/db'),
    PROMPTFOO_DISABLE_TELEMETRY: '1',
    PROMPTFOO_DISABLE_UPDATE: '1',
    PROMPTFOO_CACHE_ENABLED: 'false',
    EVALS_REPO_ROOT: repoRoot,
    EVALS_SKILL_DIR: skillFolder,
    EVALS_REF: sha,
    EVALS_RUN_ID: runId,
  };
}

/** The spans promptfoo kept for the run, written beside its results as `traces.json`; no view server is needed, `--output` already holds them. */
async function storeTraces(skillFolder: string, results: string, runId: string): Promise<void> {
  const output = path.join(results, 'promptfoo.json');
  if (!existsSync(output)) return;
  const spans = spansFromOutput(JSON.parse(readFileSync(output, 'utf8')));
  await fileTraceStore(path.join(skillFolder, 'results')).store(runId, spans);
  console.log(`${spans.length} spans in ${path.join(path.relative(process.cwd(), results), 'traces.json')}`);
}

async function main(): Promise<number> {
  const { skill, ref, passthrough } = parseArgs(process.argv.slice(2));
  const repoRoot = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const skillFolder = path.join(repoRoot, 'evals/skills', skill);
  const config = path.join(skillFolder, 'promptfooconfig.yaml');
  if (!existsSync(config)) throw new Error(`no ${path.relative(repoRoot, config)}`);
  // One commit SHA up front, so every case installs the same skill even if HEAD moves mid-run.
  const sha = git(repoRoot, 'rev-parse', '--verify', `${ref}^{commit}`);
  const runId = randomUUID().slice(0, 8);
  const results = resultsFolder(skillFolder, new Date(), runId);
  mkdirSync(results, { recursive: true });
  console.log(`${skill} at ${ref} (${sha.slice(0, 7)}), results in ${path.relative(repoRoot, results)}`);
  const args = ['eval', '--config', config, '--output', path.join(results, 'promptfoo.json'), ...passthrough];
  const binary = path.join(repoRoot, 'node_modules/.bin/promptfoo');
  const run = spawnSync(binary, args, {
    stdio: 'inherit',
    env: runEnvironment({ repoRoot, skillFolder }, sha, runId),
  });
  await storeTraces(skillFolder, results, runId);
  return run.status ?? 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

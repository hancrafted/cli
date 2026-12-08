import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { stringify } from 'yaml';
import { planRuns } from '../../core/selection.pure.ts';
import { discoverSuites } from '../../core/suites.ts';
import type { Cli } from '../../core/types.ts';
import { parseCli, type CliOptions } from './cli-args.pure.ts';
import { buildConfig, evalArgs, type PromptfooConfig } from './config.pure.ts';

const PHOENIX_URL = 'http://127.0.0.1:6006';
const PROMPTFOO_EXIT_WITH_FAILED_ROWS = 100;

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const binaryVariable = (cli: Cli): string => `EVALS_${cli.toUpperCase()}_BIN`;

function requireLiveOptIn(clis: readonly Cli[]): void {
  const unguarded = clis.filter((cli) => process.env[binaryVariable(cli)] === undefined);
  if (unguarded.length > 0 && process.env.EVALS_LIVE !== '1') {
    throw new Error(
      `runs against real CLIs (${unguarded.join(', ')}) spend subscription runs; set EVALS_LIVE=1 to opt in`,
    );
  }
}

/** Each ref becomes one commit SHA up front, so every run installs the same skill even if HEAD moves mid-run. */
function resolveRefs(repoRoot: string, refs: readonly string[]) {
  const shas = refs.map((ref) => git(repoRoot, 'rev-parse', '--verify', `${ref}^{commit}`));
  return { shas, refNames: Object.fromEntries(shas.map((sha, index) => [sha, refs[index]])) };
}

function tracingFor(repoRoot: string, options: CliOptions): { script: string; phoenixUrl: string } | undefined {
  if (!options.trace) return undefined;
  const script = path.join(repoRoot, 'evals/tracing/tracing.sh');
  const harness = path.join(repoRoot, 'evals/tracing/.venv/bin/arize-harness');
  const up = spawnSync('bash', [script, 'status'], { encoding: 'utf8' }).stdout.startsWith('up');
  if (up && existsSync(harness)) return { script, phoenixUrl: PHOENIX_URL };
  console.warn(
    'tracing is off: run `evals/tracing/tracing.sh start` and `install` for trace links (or pass --no-trace)',
  );
  return undefined;
}

function promptfooEnvironment(evalsDirectory: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PROMPTFOO_CONFIG_DIR: path.join(evalsDirectory, '.promptfoo', 'db'),
    PROMPTFOO_DISABLE_TELEMETRY: '1',
    PROMPTFOO_DISABLE_UPDATE: '1',
    PROMPTFOO_CACHE_ENABLED: 'false',
  };
}

function runPromptfoo(repoRoot: string, args: string[], evalsDirectory: string): number {
  const binary = path.join(repoRoot, 'node_modules/.bin/promptfoo');
  return spawnSync(binary, args, { stdio: 'inherit', env: promptfooEnvironment(evalsDirectory) }).status ?? 1;
}

function writeConfig(evalsDirectory: string, config: PromptfooConfig): { configPath: string; resultsPath: string } {
  const folder = path.join(evalsDirectory, '.promptfoo');
  mkdirSync(folder, { recursive: true });
  const configPath = path.join(folder, 'config.yaml');
  writeFileSync(configPath, stringify(config));
  const resultsPath = path.join(folder, `results-${new Date().toISOString().replaceAll(':', '-')}.json`);
  return { configPath, resultsPath };
}

async function run(options: CliOptions, repoRoot: string): Promise<number> {
  const evalsRoot = path.resolve(options.root ?? path.join(repoRoot, 'evals'));
  const evalsDirectory = path.join(repoRoot, 'evals');
  const { shas, refNames } = resolveRefs(repoRoot, options.refs);
  const planned = planRuns(
    await discoverSuites(evalsRoot),
    { suites: options.suites, cases: options.cases, clis: options.clis },
    shas,
  );
  console.log(`${planned.length} run groups x ${options.runs} runs`);
  if (planned.length === 0 || options.dryRun) return 0;
  requireLiveOptIn(options.clis);
  const config = buildConfig({
    planned,
    providerScript: path.join(evalsDirectory, 'runners/promptfoo/provider.ts'),
    scoringScript: path.join(evalsDirectory, 'runners/promptfoo/scoring.ts'),
    repoRoot,
    evalsRoot,
    runs: options.runs,
    concurrency: options.concurrency,
    refNames,
    tracing: tracingFor(repoRoot, options),
  });
  const { configPath, resultsPath } = writeConfig(evalsDirectory, config);
  const status = runPromptfoo(repoRoot, evalArgs(configPath, resultsPath), evalsDirectory);
  console.log('Open the viewer with: npm run evals -- view');
  return status === PROMPTFOO_EXIT_WITH_FAILED_ROWS ? 0 : status;
}

try {
  const options = parseCli(process.argv.slice(2));
  const repoRoot = git(process.cwd(), 'rev-parse', '--show-toplevel');
  process.exitCode =
    options.command === 'view'
      ? runPromptfoo(repoRoot, ['view', '-y'], path.join(repoRoot, 'evals'))
      : await run(options, repoRoot);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

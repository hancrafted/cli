import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { lastRunName } from '../regrade/replay.pure.ts';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { fileTraceStore } from '../traces/file-trace-store.ts';
import { parseArgs, resultsFolder } from './cli-args.pure.ts';
import { spansFromOutput } from './spans.pure.ts';

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** What the provider reads from its environment: where the repo and the skill's eval folder are, the skill's commit and the run id. */
function runEnvironment(
  paths: { repoRoot: string; skillFolder: string; regradeFrom?: string },
  sha: string,
  runId: string,
): NodeJS.ProcessEnv {
  const { repoRoot, skillFolder, regradeFrom } = paths;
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
    // Under --regrade the provider replays this run's outputs instead of calling a CLI; promptfoo's cache stays off either way.
    ...(regradeFrom === undefined ? {} : { EVALS_REGRADE_FROM: regradeFrom }),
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

/** pass@3 / pass^3 per case, printed and written beside the results as `report.md`. */
function storeReport(results: string): void {
  const output = path.join(results, 'promptfoo.json');
  if (!existsSync(output)) return;
  const markdown = reportMarkdown(passReport(JSON.parse(readFileSync(output, 'utf8'))));
  writeFileSync(path.join(results, 'report.md'), markdown);
  console.log(`\n${markdown}report in ${path.join(path.relative(process.cwd(), results), 'report.md')}`);
}

/** The last run's `promptfoo.json`, the outputs a re-grade scores again. */
function lastRunOutput(skillFolder: string): string {
  const root = path.join(skillFolder, 'results');
  const runs = existsSync(root)
    ? readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && existsSync(path.join(root, entry.name, 'promptfoo.json')))
        .map((entry) => entry.name)
    : [];
  return path.join(root, lastRunName(runs), 'promptfoo.json');
}

/** The `promptfoo eval` arguments; a re-grade is tagged with the run it re-scores, which `promptfoo view` shows beside the eval (each row's metadata carries it too). */
function promptfooArguments(run: {
  config: string;
  results: string;
  regradeFrom?: string;
  passthrough: readonly string[];
}): string[] {
  const base = ['eval', '--config', run.config, '--output', path.join(run.results, 'promptfoo.json')];
  if (run.regradeFrom === undefined) return [...base, ...run.passthrough];
  const regradedFrom = path.basename(path.dirname(run.regradeFrom));
  console.log(`re-grading ${regradedFrom}: its outputs, no CLI call`);
  return [...base, '--tag', `regradedFrom=${regradedFrom}`, ...run.passthrough];
}

async function main(): Promise<number> {
  const { skill, ref, regrade, passthrough } = parseArgs(process.argv.slice(2));
  const repoRoot = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const skillFolder = path.join(repoRoot, 'evals/skills', skill);
  const config = path.join(skillFolder, 'promptfooconfig.yaml');
  if (!existsSync(config)) throw new Error(`no ${path.relative(repoRoot, config)}`);
  // One commit SHA up front, so every case installs the same skill even if HEAD moves mid-run.
  const regradeFrom = regrade ? lastRunOutput(skillFolder) : undefined;
  const sha = git(repoRoot, 'rev-parse', '--verify', `${ref}^{commit}`);
  const runId = randomUUID().slice(0, 8);
  const results = resultsFolder(skillFolder, new Date(), runId);
  mkdirSync(results, { recursive: true });
  console.log(`${skill} at ${ref} (${sha.slice(0, 7)}), results in ${path.relative(repoRoot, results)}`);
  const args = promptfooArguments({ config, results, regradeFrom, passthrough });
  const binary = path.join(repoRoot, 'node_modules/.bin/promptfoo');
  const run = spawnSync(binary, args, {
    stdio: 'inherit',
    env: runEnvironment({ repoRoot, skillFolder, regradeFrom }, sha, runId),
  });
  storeReport(results);
  await storeTraces(skillFolder, results, runId);
  return run.status ?? 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

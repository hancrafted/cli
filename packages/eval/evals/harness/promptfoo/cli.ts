import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { passReport, reportMarkdown } from '../report.pure.ts';
import { resultsFolder, type RunFolder } from '../results-folder.ts';
import type { RunRow } from '../run-rows.types.ts';
import { parseArgs } from './cli-args.pure.ts';
import { readRun } from './results-reader.ts';

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

interface CliSettings {
  readonly environment: NodeJS.ProcessEnv;
}

function runEnvironment(
  paths: { settings: CliSettings; repoRoot: string; skillFolder: string; regradeFrom?: string },
  sha: string,
  runId: string,
): NodeJS.ProcessEnv {
  const { settings, repoRoot, skillFolder, regradeFrom } = paths;
  return {
    ...settings.environment,
    PROMPTFOO_CONFIG_DIR: path.join(repoRoot, 'evals/.promptfoo/db'),
    PROMPTFOO_DISABLE_TELEMETRY: '1',
    PROMPTFOO_DISABLE_UPDATE: '1',
    PROMPTFOO_CACHE_ENABLED: 'false',
    EVALS_REPO_ROOT: repoRoot,
    EVALS_SKILL_DIR: skillFolder,
    EVALS_REF: sha,
    EVALS_RUN_ID: runId,
    ...(regradeFrom === undefined ? {} : { EVALS_REGRADE_FROM: regradeFrom }),
  };
}

const shown = (file: string): string => path.relative(process.cwd(), file);

function storeReport(run: RunFolder, rows: RunRow[]): void {
  const markdown = reportMarkdown(passReport(rows));
  writeFileSync(run.report, markdown);
  console.log(`\n${markdown}report in ${shown(run.report)}`);
}

function promptfooArguments(run: {
  config: string;
  output: string;
  regradeFrom?: RunFolder;
  passthrough: readonly string[];
}): string[] {
  const base = ['eval', '--config', run.config, '--output', run.output];
  if (run.regradeFrom === undefined) return [...base, ...run.passthrough];
  const regradedFrom = run.regradeFrom.name;
  console.log(`re-grading ${regradedFrom}: its outputs, no CLI call`);
  return [...base, '--tag', `regradedFrom=${regradedFrom}`, ...run.passthrough];
}

function main(settings: CliSettings): number {
  const { skill, ref, regrade, passthrough } = parseArgs(process.argv.slice(2));
  const repoRoot = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const skillFolder = path.join(repoRoot, 'evals/skills', skill);
  const config = path.join(skillFolder, 'promptfooconfig.yaml');
  if (!existsSync(config)) throw new Error(`no ${path.relative(repoRoot, config)}`);
  const results = resultsFolder(skillFolder);
  const regradeFrom = regrade ? results.latestRun() : undefined;
  const sha = git(repoRoot, 'rev-parse', '--verify', `${ref}^{commit}`);
  const runId = randomUUID().slice(0, 8);
  const run = results.createRun(new Date(), runId);
  console.log(`${skill} at ${ref} (${sha.slice(0, 7)}), results in ${path.relative(repoRoot, run.path)}`);
  const args = promptfooArguments({ config, output: run.promptfoo, regradeFrom, passthrough });
  const binary = path.join(repoRoot, 'node_modules/.bin/promptfoo');
  const promptfoo = spawnSync(binary, args, {
    stdio: 'inherit',
    env: runEnvironment({ settings, repoRoot, skillFolder, regradeFrom: regradeFrom?.promptfoo }, sha, runId),
  });
  if (existsSync(run.promptfoo)) {
    const record = readRun(run.promptfoo);
    storeReport(run, record.rows);
    const { spans } = record;
    run.writeTraces(spans);
    console.log(`${spans.length} spans in ${shown(run.traces)}`);
  }
  return promptfoo.status ?? 1;
}

try {
  process.exitCode = main({ environment: process.env });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

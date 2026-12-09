import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, resultsFolder } from './cli-args.pure.ts';

const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/** What the provider reads from its environment: where the repo, the skill's eval folder and the results are. */
function runEnvironment(
  paths: { repoRoot: string; skillFolder: string; results: string },
  sha: string,
): NodeJS.ProcessEnv {
  const { repoRoot, skillFolder, results } = paths;
  return {
    ...process.env,
    PROMPTFOO_CONFIG_DIR: path.join(repoRoot, 'evals/.promptfoo/db'),
    PROMPTFOO_DISABLE_TELEMETRY: '1',
    PROMPTFOO_DISABLE_UPDATE: '1',
    PROMPTFOO_CACHE_ENABLED: 'false',
    EVALS_REPO_ROOT: repoRoot,
    EVALS_SKILL_DIR: skillFolder,
    EVALS_REF: sha,
    EVALS_RESULTS_DIR: results,
  };
}

function main(): number {
  const { skill, ref, passthrough } = parseArgs(process.argv.slice(2));
  const repoRoot = git(process.cwd(), 'rev-parse', '--show-toplevel');
  const skillFolder = path.join(repoRoot, 'evals/skills', skill);
  const config = path.join(skillFolder, 'promptfooconfig.yaml');
  if (!existsSync(config)) throw new Error(`no ${path.relative(repoRoot, config)}`);
  // One commit SHA up front, so every case installs the same skill even if HEAD moves mid-run.
  const sha = git(repoRoot, 'rev-parse', '--verify', `${ref}^{commit}`);
  const results = resultsFolder(skillFolder, new Date(), randomUUID().slice(0, 8));
  mkdirSync(results, { recursive: true });
  console.log(`${skill} at ${ref} (${sha.slice(0, 7)}), results in ${path.relative(repoRoot, results)}`);
  const args = ['eval', '--config', config, '--output', path.join(results, 'promptfoo.json'), ...passthrough];
  const binary = path.join(repoRoot, 'node_modules/.bin/promptfoo');
  return (
    spawnSync(binary, args, { stdio: 'inherit', env: runEnvironment({ repoRoot, skillFolder, results }, sha) })
      .status ?? 1
  );
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

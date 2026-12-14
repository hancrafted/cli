import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const USAGE = 'usage: node .audit/u5b-eval-strip.mjs check|strip [eval-dir]';
const [, , mode, directoryArgument] = process.argv;
if (mode !== 'check' && mode !== 'strip') {
  console.error(USAGE);
  process.exit(2);
}

const keepListFile = path.join(import.meta.dirname, 'u5b-eval-keep.txt');
const manifestFile = path.join(import.meta.dirname, 'u5b-eval-kept-files.txt');
const removedFile = path.join(import.meta.dirname, 'u5b-eval-removed.tsv');
const directory = path.resolve(directoryArgument ?? path.join(import.meta.dirname, '../packages/eval'));

const entries = readFileSync(keepListFile, 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '')
  .map((line) => line.split('\t')[0]);
const kept = entries.filter((entry) => !entry.startsWith('!'));
const excluded = entries.filter((entry) => entry.startsWith('!')).map((entry) => entry.slice(1));

const matches = (file, entry) => (entry.endsWith('/') ? file.startsWith(entry) : file === entry);
const isKept = (file) => kept.some((entry) => matches(file, entry)) && !excluded.some((entry) => matches(file, entry));

const git = (...args) => execFileSync('git', ['-C', directory, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const trackedFiles = () => git('ls-files', '-z', '--', '.').split('\0').filter((file) => file !== '');

const KEPT_SCRIPTS = ['evals', 'evals:view', 'evals:export'];
const KEPT_DEPENDENCIES = [
  '@opentelemetry/otlp-transformer',
  '@opentelemetry/resources',
  '@types/node',
  'promptfoo',
  'vitest',
  'yaml',
];
const GITIGNORE = ['node_modules/', 'coverage/', 'evals/.promptfoo/', 'evals/skills/*/results/', ''].join('\n');

const pick = (record, names) => Object.fromEntries(Object.entries(record).filter(([name]) => names.includes(name)));

function trimPackageJson() {
  const file = path.join(directory, 'package.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const trimmed = {
    ...manifest,
    scripts: pick(manifest.scripts ?? {}, KEPT_SCRIPTS),
    devDependencies: pick(manifest.devDependencies ?? {}, KEPT_DEPENDENCIES),
  };
  writeFileSync(file, `${JSON.stringify(trimmed, null, 2)}\n`);
}

function strip() {
  const doomed = trackedFiles().filter((file) => !isKept(file));
  for (let start = 0; start < doomed.length; start += 200) {
    git('rm', '-q', '--', ...doomed.slice(start, start + 200));
  }
  trimPackageJson();
  writeFileSync(path.join(directory, '.gitignore'), GITIGNORE);
  execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: directory,
    stdio: 'inherit',
  });
  console.log(`removed ${doomed.length} files`);
}

const lines = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '');

function deletedKeptFiles(files) {
  const present = new Set(files);
  const manifest = lines(manifestFile);
  const removed = lines(removedFile).map((line) => line.split('\t'));
  const recorded = new Set(removed.map(([file]) => file));
  const deleted = manifest.filter((file) => !present.has(file) && !recorded.has(file));
  const revived = removed.map(([file]) => file).filter((file) => present.has(file));
  const unknown = removed.map(([file]) => file).filter((file) => !manifest.includes(file));
  const unexplained = removed.filter(([, unit, reason]) => !unit || !reason).map(([file]) => file);
  return { deleted, revived, unknown, unexplained };
}

function check() {
  const files = trackedFiles();
  const unlisted = files.filter((file) => !isKept(file));
  const stale = kept.filter((entry) => !files.some((file) => matches(file, entry)));
  const { deleted, revived, unknown, unexplained } = deletedKeptFiles(files);
  console.log(`${path.relative(process.cwd(), directory) || '.'}: ${files.length} files, ${kept.length} keep entries`);
  for (const entry of kept) console.log(`  ${files.filter((file) => matches(file, entry) && isKept(file)).length}\t${entry}`);
  if (unlisted.length > 0) console.log(`UNLISTED:\n${unlisted.join('\n')}`);
  if (stale.length > 0) console.log(`KEEP ENTRY MATCHES NOTHING:\n${stale.join('\n')}`);
  if (deleted.length > 0) console.log(`KEPT FILE DELETED (record it in ${path.basename(removedFile)} with its unit and reason):\n${deleted.join('\n')}`);
  if (revived.length > 0) console.log(`LISTED AS REMOVED BUT TRACKED:\n${revived.join('\n')}`);
  if (unknown.length > 0) console.log(`LISTED AS REMOVED BUT NOT IN ${path.basename(manifestFile)}:\n${unknown.join('\n')}`);
  if (unexplained.length > 0) console.log(`REMOVED WITHOUT UNIT OR REASON:\n${unexplained.join('\n')}`);
  const problems = [unlisted, stale, deleted, revived, unknown, unexplained];
  const clean = problems.every((list) => list.length === 0);
  console.log(clean ? 'OK: only listed files remain' : 'FAIL');
  return clean ? 0 : 1;
}

if (mode === 'strip') strip();
process.exitCode = check();

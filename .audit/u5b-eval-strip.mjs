import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const USAGE =
  'usage: node .audit/u5b-eval-strip.mjs check|strip [eval-dir] | kept <file> | unclassified <added-list> | sync <deleted-list> <added-list>';
const [, , mode, directoryArgument] = process.argv;
if (!['check', 'strip', 'kept', 'unclassified', 'sync'].includes(mode)) {
  console.error(USAGE);
  process.exit(2);
}

const keepListFile = path.join(import.meta.dirname, 'u5b-eval-keep.txt');
const manifestFile = path.join(import.meta.dirname, 'u5b-eval-kept-files.txt');
const removedFile = path.join(import.meta.dirname, 'u5b-eval-removed.tsv');
const allowFile = path.join(import.meta.dirname, 'u5b-eval-remove-allow.txt');
const directory = path.resolve(
  mode === 'check' || mode === 'strip' ? (directoryArgument ?? path.join(import.meta.dirname, '../packages/eval')) : path.join(import.meta.dirname, '../packages/eval'),
);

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

function sync(deletedListFile, addedListFile) {
  const deletedUpstream = new Set(lines(deletedListFile));
  const addedUpstream = lines(addedListFile);
  const doomed = trackedFiles().filter((file) => !isKept(file));
  for (let start = 0; start < doomed.length; start += 200) {
    git('rm', '-q', '-f', '--', ...doomed.slice(start, start + 200));
  }
  const present = new Set(trackedFiles());
  const manifest = new Set(lines(manifestFile).filter((file) => !deletedUpstream.has(file)));
  const added = addedUpstream.filter((file) => present.has(file));
  for (const file of added) manifest.add(file);
  writeFileSync(manifestFile, `${[...manifest].sort().join('\n')}\n`);
  const removed = lines(removedFile).filter((line) => !deletedUpstream.has(line.split('\t')[0]));
  writeFileSync(removedFile, `${removed.join('\n')}\n`);
  for (const file of addedUpstream) console.log(`${present.has(file) ? 'KEEP' : 'REMOVE'}\tnew upstream\t${file}`);
  for (const file of deletedUpstream) console.log(`DROP\tdeleted upstream\t${file}`);
  console.log(`removed by the strip: ${doomed.length}`);
}

function unclassified(addedListFile) {
  const allowed = lines(allowFile);
  const bad = lines(addedListFile).filter((file) => !isKept(file) && !allowed.some((entry) => matches(file, entry)));
  if (bad.length === 0) return 0;
  console.log(
    `NEW UPSTREAM FILES THE STRIP WOULD REMOVE (keep them in ${path.basename(keepListFile)} or allow their removal in ${path.basename(allowFile)}):\n${bad.join('\n')}`,
  );
  return 1;
}

if (mode === 'unclassified') {
  process.exit(unclassified(directoryArgument));
}
if (mode === 'kept') {
  process.exit(isKept(directoryArgument ?? '') ? 0 : 1);
}
if (mode === 'sync') {
  sync(directoryArgument, process.argv[4]);
} else {
  if (mode === 'strip') strip();
  process.exitCode = check();
}

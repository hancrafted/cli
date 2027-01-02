import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { approvedTexts } from './approve.ts';
import { withNewNames } from './texts.ts';
import { migratedProject, migratedUser } from './translate.ts';
import type { Migrated } from './translate.ts';

const NEW_FILE = 'hancrafted.config.yaml';
const OLD_FILE = 'harness.config.json';
const OLD_USER_FILE = 'hancrafted/config.json';
const TEXTS = ['case.yaml', 'stdout.txt', 'stderr.txt', 'checks-that-ran.txt', 'last-commit.txt'];
const USAGE =
  'usage: node scripts/one-config/migrate.ts --sections=<name>,... [--texts] [--approved-in=<link>] <file or folder>...';

const textAt = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');

function filesBelow(paths: readonly string[]): string[] {
  const listing = ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...paths];
  const { status, stdout, stderr } = spawnSync('git', listing, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (status !== 0) throw new Error(stderr);
  return [...new Set(stdout.split('\0'))].filter((path) => path !== '' && existsSync(path));
}

function write(path: string, text: string | undefined): void {
  if (text === undefined) rmSync(path);
  else if (!existsSync(path) || textAt(path) !== text) writeFileSync(path, text);
  else return;
  console.log(`${text === undefined ? 'removed' : 'wrote'} ${path}`);
}

function migrate(path: string, change: (old: string, present: string) => Migrated | undefined): void {
  const target = join(dirname(path), NEW_FILE);
  const migrated = change(textAt(path), textAt(target));
  if (migrated === undefined) return;
  write(target, migrated.config);
  write(path, migrated.rest);
}

function valueOf(name: string, options: readonly string[]): string | undefined {
  return options.find((option) => option.startsWith(`--${name}=`))?.slice(name.length + 3);
}

interface Call {
  readonly sections: readonly string[];
  readonly paths: readonly string[];
  readonly withTexts: boolean;
  readonly link: string | undefined;
}

function callOf(argv: readonly string[]): Call {
  const options = argv.filter((argument) => argument.startsWith('--'));
  const paths = argv.filter((argument) => !argument.startsWith('--'));
  const sections = valueOf('sections', options)?.split(',');
  if (sections === undefined || paths.length === 0) throw new Error(USAGE);
  return { sections, paths, withTexts: options.includes('--texts'), link: valueOf('approved-in', options) };
}

function main({ sections, paths, withTexts, link }: Call): void {
  const files = filesBelow(paths);
  for (const path of files.filter((file) => basename(file) === OLD_FILE)) {
    migrate(path, (old, present) => migratedProject(old, { present, sections }));
  }
  for (const path of sections.includes('slots') ? files.filter((file) => file.endsWith(OLD_USER_FILE)) : []) {
    migrate(path, migratedUser);
  }
  for (const path of withTexts ? files.filter((file) => TEXTS.includes(basename(file))) : []) {
    write(path, withNewNames(textAt(path), sections));
  }
  if (link !== undefined) write('scripts/acceptance-changes.json', approvedTexts(paths, link));
}

main(callOf(process.argv.slice(2)));

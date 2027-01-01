import { isUtf8 } from 'node:buffer';
import { chmodSync, cpSync, existsSync, globSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { readlinkSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const REPOSITORY = process.cwd();
export const RUN_RECORDS = '.hancrafted/runs';

export type Tree = Readonly<Record<string, string>>;

export interface Layer {
  readonly folder?: string;
  readonly copies?: Readonly<Record<string, string>>;
  readonly links?: Readonly<Record<string, string>>;
  readonly removes?: readonly string[];
}

function copy(source: string, target: string): void {
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target);
  chmodSync(target, statSync(source).mode);
}

function copyShipped(root: string, target: string, pattern: string): void {
  const sources = globSync(pattern, { cwd: REPOSITORY });
  if (sources.length === 0) throw new Error(`copies: no file of the repository matches ${pattern}`);
  for (const source of sources)
    copy(join(REPOSITORY, source), join(root, target, target.endsWith('/') ? basename(source) : ''));
}

function link(root: string, path: string, target: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  rmSync(join(root, path), { force: true });
  symlinkSync(target, join(root, path));
}

function remove(root: string, path: string): void {
  if (lstatSync(join(root, path), { throwIfNoEntry: false }) === undefined)
    throw new Error(`removes: the project holds no ${path}`);
  rmSync(join(root, path), { recursive: true });
}

const pairs = (record: Readonly<Record<string, string>> | undefined): [string, string][] =>
  Object.entries(record ?? {});

export function apply(root: string, layer: Layer): void {
  for (const path of layer.removes ?? []) remove(root, path);
  for (const [target, pattern] of pairs(layer.copies)) copyShipped(root, target, pattern);
  for (const [path, target] of pairs(layer.links)) link(root, path, target);
  if (layer.folder !== undefined && existsSync(layer.folder))
    cpSync(layer.folder, root, { recursive: true, verbatimSymlinks: true });
}

function contentsOf(file: string): [string, string] {
  const bytes = readFileSync(file);
  return isUtf8(bytes) ? ['', bytes.toString('utf8')] : [' (not UTF-8)', bytes.toString('latin1')];
}

const holdsRunRecords = (path: string): boolean => `/${path}`.endsWith(`/${RUN_RECORDS}`);

export function treeOf(root: string, below = ''): Tree {
  const names = readdirSync(join(root, below)).filter((name) => name !== '.git');
  return Object.fromEntries(
    names.flatMap((name) => {
      const path = join(below, name);
      const status = lstatSync(join(root, path));
      if (status.isDirectory() && holdsRunRecords(path)) return [];
      if (status.isDirectory()) return Object.entries(treeOf(root, path));
      if (status.isSymbolicLink()) return [[path, `link to ${readlinkSync(join(root, path))}`]];
      const mark = (status.mode & 0o100) === 0 ? '' : ' (executable)';
      const [encoding, contents] = contentsOf(join(root, path));
      return [[`${path}${mark}${encoding}`, contents]];
    }),
  );
}

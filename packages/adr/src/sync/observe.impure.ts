import { posix } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { ADRS_TARGET, CONFIG_PATH, RULES_FOLDER } from './desire.pure.ts';
import { parseJsonObject } from './json-object.pure.ts';
import type { Desired, DesiredLink, LinkState, Observed } from './sync.types.ts';

export const absolute = (cwd: AbsolutePath, relative: string): AbsolutePath =>
  posix.join(cwd, relative) as AbsolutePath;

function textAt(fs: Fs, path: AbsolutePath): string | undefined {
  const read = fs.read(path);
  return read.kind === 'text' ? read.text : undefined;
}

function linkState(fs: Fs, cwd: AbsolutePath, link: DesiredLink): LinkState {
  const path = absolute(cwd, link.path);
  const kind = fs.kindOf(path, false);
  if (kind === undefined) return 'missing';
  if (kind !== 'symlink') return 'other';
  const linked = fs.realPath(path);
  return linked !== undefined && linked === fs.realPath(absolute(cwd, `${posix.dirname(link.path)}/${link.target}`))
    ? 'ok'
    : 'wrong';
}

function configAt(fs: Fs, cwd: AbsolutePath): Observed['config'] {
  const text = textAt(fs, absolute(cwd, CONFIG_PATH));
  return text === undefined ? undefined : parseJsonObject(text, CONFIG_PATH);
}

export function observe(fs: Fs, cwd: AbsolutePath, desired: Desired): Observed {
  const paths = [...desired.files, ...desired.seeds].map((file) => file.path);
  return {
    texts: Object.fromEntries(paths.map((path) => [path, textAt(fs, absolute(cwd, path))])),
    config: configAt(fs, cwd),
    adrFolder: fs.list(absolute(cwd, ADRS_TARGET))?.map((entry) => entry.name) ?? [],
    links: Object.fromEntries(desired.links.map((link) => [link.path, linkState(fs, cwd, link)])),
    ruleLinks:
      fs
        .list(absolute(cwd, RULES_FOLDER))
        ?.filter((entry) => entry.kind === 'symlink')
        .map((entry) => entry.name) ?? [],
  };
}

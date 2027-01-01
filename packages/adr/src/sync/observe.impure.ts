import { posix } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { ADRS_TARGET, CONFIG_PATH, RULES_FOLDER } from './desire.pure.ts';
import { parseJsonObject } from './json-object.pure.ts';
import { absolute, readInput, unreadableFolders } from './read-input.impure.ts';
import { retiredAdrFiles } from './retire.pure.ts';
import type { Desired, DesiredLink, InputRead, LinkState, Observed } from './sync.types.ts';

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

function configOf(read: InputRead): Observed['config'] {
  return read.kind === 'text' ? parseJsonObject(read.text, CONFIG_PATH) : undefined;
}

export function observe(fs: Fs, cwd: AbsolutePath, desired: Desired): Observed {
  const config = readInput(fs, cwd, CONFIG_PATH);
  const texts = [...desired.files, ...desired.seeds].map(({ path }) => ({ path, read: readInput(fs, cwd, path) }));
  const adrFolder = fs.list(absolute(cwd, ADRS_TARGET))?.map((entry) => entry.name) ?? [];
  const retired = retiredAdrFiles(adrFolder, desired.retire).map((file) => {
    const path = `${ADRS_TARGET}/${file}`;
    return { path, read: readInput(fs, cwd, path) };
  });
  const every = [...texts, ...retired];
  const folders = [ADRS_TARGET, RULES_FOLDER].flatMap((path) => unreadableFolders(fs, cwd, path));
  const files = [config, ...every.map(({ read }) => read)].flatMap((read) =>
    read.kind === 'unreadable' ? [read.input] : [],
  );
  return {
    unreadable: folders.length > 0 ? folders : files,
    texts: Object.fromEntries(every.map(({ path, read }) => [path, read.kind === 'text' ? read.text : undefined])),
    config: configOf(config),
    adrFolder,
    links: Object.fromEntries(desired.links.map((link) => [link.path, linkState(fs, cwd, link)])),
    ruleLinks:
      fs
        .list(absolute(cwd, RULES_FOLDER))
        ?.filter((entry) => entry.kind === 'symlink')
        .map((entry) => entry.name) ?? [],
  };
}

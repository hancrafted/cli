import { basename, join } from 'node:path';
import { retiredAdrFiles } from '@hancrafted/adr/contract';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { Action } from '../plan/plan.types.ts';
import { appendedText } from './append-lines.pure.ts';
import { ensureFolderOf, at, exists, fileMode, readText } from './file-access.impure.ts';
import { mergeJsonText } from './json-merge.pure.ts';
import { applyManagedBlock } from './managed-block.pure.ts';
import { mergedPackageJson, minimalPackageJson } from './package-json.pure.ts';
import type { Session } from './session.types.ts';

export const ofKind = <K extends Action['kind']>(actions: Action[], kind: K): Extract<Action, { kind: K }>[] =>
  actions.filter((action): action is Extract<Action, { kind: K }> => action.kind === kind);

export function ensurePackageJsonStep(session: Session): void {
  const path = at(session, 'package.json');
  if (exists(session.ports.fs, path)) return;
  session.log('init   package.json (minimal)');
  if (!session.dryRun) session.ports.fs.write(path, minimalPackageJson(basename(session.cwd)));
}

export function mergeStep(actions: Action[], session: Session): void {
  const patches = ofKind(actions, 'mergePackageJson').map((action) => action.patch);
  if (patches.length === 0) return;
  const keys = patches.flatMap((patch) => Object.keys(patch.scripts ?? {}));
  session.log(`merge  package.json scripts: ${keys.join(', ')}`);
  if (session.dryRun) return;
  const path = at(session, 'package.json');
  session.ports.fs.write(path, mergedPackageJson(readText(session.ports.fs, path) ?? '{}', patches));
}

export function mergeJsonStep(actions: Action[], session: Session): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'mergeJson')) {
    session.log(`merge  ${action.path} keys: ${Object.keys(action.patch).join(', ')}`);
    if (session.dryRun) continue;
    const path = at(session, action.path);
    const merged = mergeJsonText(readText(fs, path), action.patch, action.path);
    ensureFolderOf(fs, path);
    fs.write(path, merged);
  }
}

export function managedBlockStep(actions: Action[], session: Session): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'managedBlock')) {
    session.log(`block  ${action.path} (harness:begin..harness:end)`);
    if (session.dryRun) continue;
    const path = at(session, action.path);
    const text = applyManagedBlock(readText(fs, path), action);
    ensureFolderOf(fs, path);
    fs.write(path, text, fileMode(action.path));
  }
}

export function appendStep(actions: Action[], session: Session): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'appendLines')) {
    session.log(`append ${action.path} += ${[...new Set(action.lines)].join(', ')}`);
    if (session.dryRun) continue;
    const path = at(session, action.path);
    const existing = readText(fs, path) ?? '';
    const text = appendedText(existing, action.lines);
    if (text !== undefined) fs.write(path, text);
  }
}

export function writeStep(actions: Action[], session: Session): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'writeFile')) {
    const target = at(session, action.path);
    if (!action.overwrite && exists(fs, target)) {
      session.log(`skip   ${action.path} (exists, not overwritten)`);
      continue;
    }
    session.log(`write  ${action.path}`);
    if (session.dryRun) continue;
    ensureFolderOf(fs, target);
    fs.write(target, action.contents, fileMode(action.path));
  }
}

export function retireStep(actions: Action[], session: Session): void {
  const { fs } = session.ports;
  const directory = at(session, '.archgate/adrs');
  for (const action of ofKind(actions, 'retireAdrs')) {
    const listing = fs.list(directory)?.map((entry) => entry.name) ?? [];
    for (const file of retiredAdrFiles(listing, action.policy)) {
      session.log(`delete .archgate/adrs/${file} (retired harness ADR)`);
      if (session.dryRun) continue;
      fs.remove(join(directory, file) as AbsolutePath);
      if (file.endsWith('.md')) fs.remove(at(session, `.claude/rules/${file.toLowerCase()}`));
    }
  }
}

export function symlinkStep(actions: Action[], session: Session): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'symlink')) {
    session.log(`symlink ${action.path} -> ${action.target}`);
    if (session.dryRun) continue;
    const link = at(session, action.path);
    try {
      ensureFolderOf(fs, link);
      if (fs.kindOf(link, false) === 'directory') throw new Error(`${action.path} is a directory`);
      fs.remove(link);
      fs.link(action.target, link);
    } catch (cause) {
      throw new Error(
        `symlink ${action.path} -> ${action.target} failed: a real symlink is required ` +
          `(a copied file would invert archgate's adr-claude-rules-symlink check); this ` +
          `platform may need elevated permissions, e.g. Windows Developer Mode (#4)`,
        { cause },
      );
    }
  }
}

export function noticeStep(actions: Action[], session: Session): void {
  for (const action of ofKind(actions, 'notice')) session.log(`notice ${action.message}`);
}

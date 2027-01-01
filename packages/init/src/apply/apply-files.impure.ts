import { basename } from 'node:path';

import { mergeJsonText } from '../plan/json-merge.pure.ts';
import { ofKind } from '../plan/of-kind.pure.ts';
import type { Action } from '../plan/plan.types.ts';
import { appendedText } from './append-lines.pure.ts';
import { ensureFolderOf, at, exists, fileMode, readText } from './file-access.impure.ts';
import { keepingLayout } from './keep-layout.pure.ts';
import { applyManagedBlock } from './managed-block.pure.ts';
import { mergedPackageJson, minimalPackageJson } from './package-json.pure.ts';
import type { ApplyContext } from './session.types.ts';

export function ensurePackageJsonStep(session: ApplyContext): void {
  const path = at(session, 'package.json');
  if (exists(session.ports.fs, path)) return;
  session.log('init   package.json (minimal)');
  session.ports.fs.write(path, minimalPackageJson(basename(session.cwd)));
}

export function mergeStep(actions: Action[], session: ApplyContext): void {
  const patches = ofKind(actions, 'mergePackageJson').map((action) => action.patch);
  if (patches.length === 0) return;
  const path = at(session, 'package.json');
  session.ports.fs.write(path, mergedPackageJson(readText(session.ports.fs, path) ?? '{}', patches));
}

export function mergeJsonStep(actions: Action[], session: ApplyContext): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'mergeJson')) {
    const path = at(session, action.path);
    const merged = mergeJsonText(readText(fs, path), action);
    ensureFolderOf(fs, path);
    fs.write(path, merged);
  }
}

export function managedBlockStep(actions: Action[], session: ApplyContext): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'managedBlock')) {
    const path = at(session, action.path);
    const text = applyManagedBlock(readText(fs, path), action);
    ensureFolderOf(fs, path);
    fs.write(path, text, fileMode(action.path));
  }
}

export function appendStep(actions: Action[], session: ApplyContext): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'appendLines')) {
    const path = at(session, action.path);
    const existing = readText(fs, path) ?? '';
    if (appendedText(existing.replaceAll('\r\n', '\n'), action.lines) === undefined) continue;
    fs.write(
      path,
      keepingLayout(existing === '' ? undefined : existing, (body = '') => appendedText(body, action.lines) ?? body),
    );
  }
}

export function writeStep(actions: Action[], session: ApplyContext): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'writeFile')) {
    const target = at(session, action.path);
    if (!action.overwrite && exists(fs, target)) {
      session.log(`skip   ${action.path} (exists, not overwritten)`);
      continue;
    }
    ensureFolderOf(fs, target);
    fs.write(target, action.contents, fileMode(action.path));
  }
}

export function removeStep(actions: Action[], session: ApplyContext): void {
  for (const action of ofKind(actions, 'remove')) {
    session.ports.fs.remove(at(session, action.path));
  }
}

export function symlinkStep(actions: Action[], session: ApplyContext): void {
  const { fs } = session.ports;
  for (const action of ofKind(actions, 'symlink')) {
    const link = at(session, action.path);
    const existing = fs.kindOf(link, false);
    if (existing !== undefined && existing !== 'symlink') {
      throw new Error(`${action.path} is a file or folder, not a link; init replaces only links`);
    }
    try {
      ensureFolderOf(fs, link);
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

import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { EXCLUDED_FILES, EXCLUDED_FOLDERS, folderName } from '../update/skill-folder.pure.ts';

const LOCK_FILE = 'skills-lock.json';

const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

interface StoredLock {
  readonly skills?: Record<string, { readonly sourceType?: string } | null>;
}

function restoredNames(fs: Fs, cwd: AbsolutePath): string[] {
  const read = fs.read(join(cwd, LOCK_FILE) as AbsolutePath);
  if (read.kind !== 'text') return [];
  try {
    const { skills } = JSON.parse(read.text) as StoredLock;
    return Object.entries(skills ?? {})
      .filter(([, entry]) => entry?.sourceType !== 'node_modules')
      .map(([name]) => name);
  } catch {
    return [];
  }
}

function utf8Text(bytes: Uint8Array): string | undefined {
  try {
    return UTF8.decode(bytes);
  } catch {
    return undefined;
  }
}

function convert(fs: Fs, path: AbsolutePath): void {
  const bytes = fs.readBytes(path);
  const text = bytes === undefined || bytes.includes(0) ? undefined : utf8Text(bytes);
  if (text === undefined || !text.includes('\r\n')) return;
  fs.write(path, text.replaceAll('\r\n', '\n'));
}

function normalizeBelow(fs: Fs, directory: AbsolutePath): void {
  for (const { name, kind } of fs.list(directory) ?? []) {
    const path = join(directory, name) as AbsolutePath;
    if (kind === 'directory' && !EXCLUDED_FOLDERS.has(name)) normalizeBelow(fs, path);
    else if (kind === 'file' && !EXCLUDED_FILES.has(name)) convert(fs, path);
  }
}

export function normalizeFolders(fs: Fs, folders: readonly AbsolutePath[]): void {
  for (const folder of folders) {
    if (fs.kindOf(folder, false) === 'directory') normalizeBelow(fs, folder);
  }
}

export function foldersPresent(fs: Fs, cwd: AbsolutePath, skillsFolder: string): ReadonlySet<string> {
  return new Set((fs.list(join(cwd, skillsFolder) as AbsolutePath) ?? []).map(({ name }) => name));
}

export function normalizeLineEndings(
  fs: Fs,
  cwd: AbsolutePath,
  { skillsFolder, preexisting = new Set() }: { skillsFolder: string; preexisting?: ReadonlySet<string> },
): void {
  const installed = restoredNames(fs, cwd)
    .map(folderName)
    .filter((folder) => !preexisting.has(folder));
  normalizeFolders(
    fs,
    installed.map((folder) => join(cwd, skillsFolder, folder) as AbsolutePath),
  );
}

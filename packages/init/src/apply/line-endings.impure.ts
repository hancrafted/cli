import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

const LOCK_FILE = 'skills-lock.json';

const FOLDER_NAME = /^(?!\.\.?$)[^/\\]+$/;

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
      .filter(([name, entry]) => FOLDER_NAME.test(name) && entry?.sourceType !== 'node_modules')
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
  for (const entry of fs.list(directory) ?? []) {
    const path = join(directory, entry.name) as AbsolutePath;
    if (entry.kind === 'directory') normalizeBelow(fs, path);
    else if (entry.kind === 'file') convert(fs, path);
  }
}

export function normalizeLineEndings(fs: Fs, cwd: AbsolutePath, skillsFolder: string): void {
  for (const name of restoredNames(fs, cwd)) {
    const folder = join(cwd, skillsFolder, name) as AbsolutePath;
    if (fs.kindOf(folder, false) === 'directory') normalizeBelow(fs, folder);
  }
}

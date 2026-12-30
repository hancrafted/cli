import type { AnswerKey, CommittedFile } from './answer-key.types.ts';

const LISTED = /^\S+ \S+ (\S+)\t(.*)$/s;

export const committedFiles = (listed: string): readonly CommittedFile[] =>
  listed.split('\0').flatMap((line) => {
    const [, blob, path] = LISTED.exec(line) ?? [];
    return blob === undefined || path === undefined ? [] : [{ blob, path }];
  });

export const folded = (path: string): string => path.normalize('NFC').toLowerCase();

const endsWithPath = (path: string, ending: string): boolean => `/${folded(path)}`.endsWith(`/${folded(ending)}`);

function foldersOf(path: string): readonly string[] {
  const names = path.split('/').slice(0, -1);
  return ['', ...names.map((_name, index) => names.slice(0, index + 1).join('/'))];
}

export function heldIn(files: readonly CommittedFile[], { blob, folders, outside }: AnswerKey): string | undefined {
  const isKeyFolder = (folder: string): boolean =>
    folders.some((each) => endsWithPath(folder, each)) || (outside !== undefined && endsWithPath(outside, folder));
  return files.find((file) => file.blob === blob || foldersOf(file.path).some(isKeyFolder))?.path;
}

import { fileNameOf, folderOf } from '../../../foundation/lib/tree/selector-grammar.pure.ts';
import { inTreeOrder } from '../../../foundation/lib/tree/tree-path.pure.ts';
import type { FolderMember, FolderQuestion } from './index-plan.types.ts';

const ROOT_FOLDER = './';
const INDEX_FILE = 'index.md';

function withoutSlash(folder: string): string {
  return folder.slice(0, -1);
}

function pathIn(folder: string, name: string): string {
  return folder === ROOT_FOLDER ? name : `${folder}${name}`;
}

export function indexPathOf(folder: string): string {
  return pathIn(folder, INDEX_FILE);
}

export function membersOf(question: FolderQuestion, governed: readonly string[]): readonly FolderMember[] {
  const { folder, named, descriptionSource } = question;
  const documents = governed
    .filter((path) => folderOf(path) === folder && path !== indexPathOf(folder))
    .map((path) => ({ name: fileNameOf(path), path }))
    .map(({ name, path }) => ({ name, path, fallbackText: name.replace(/\.md$/, ''), target: name }));
  const children = named
    .filter((child) => child !== ROOT_FOLDER && folderOf(withoutSlash(child)) === folder)
    .map((child) => ({ child, name: fileNameOf(withoutSlash(child)) }))
    .map(({ child, name }) => ({
      name,
      path: pathIn(child, descriptionSource),
      fallbackText: name,
      target: `${name}/${INDEX_FILE}`,
    }));
  const byName = new Map([...documents, ...children].map((member) => [member.name, member]));
  return inTreeOrder([...byName.keys()]).flatMap((name) => byName.get(name) ?? []);
}

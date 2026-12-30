import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { Unreadable } from './decision.types.ts';
import type { NewRecord, RecordFolder, RecordsRead, StorePorts } from './record-folder.types.ts';

const SUFFIX = '.json';

export function saveRecord({ fs }: StorePorts, { folder, name, item }: NewRecord): void {
  const file = join(folder, `${name.replaceAll(':', '-')}${SUFFIX}`) as AbsolutePath;
  const temporary = `${file}.tmp` as AbsolutePath;
  fs.makeDirectory(folder, false);
  fs.write(temporary, `${JSON.stringify(item)}\n`);
  if (fs.rename(temporary, file) !== 'renamed') throw new Error(`cannot save ${file}`);
}

function namesIn({ fs }: StorePorts, folder: AbsolutePath): readonly string[] | undefined {
  const listed = fs.list(folder);
  if (listed === undefined) return fs.kindOf(folder, true) === undefined ? [] : undefined;
  return listed.map(({ name }) => name).filter((name) => name.endsWith(SUFFIX));
}

export function readRecords<Item extends object>(
  ports: StorePorts,
  { path, parse }: RecordFolder<Item>,
): RecordsRead<Item> {
  const names = namesIn(ports, path);
  if (names === undefined) return { items: [], unreadable: [{ file: path, problem: 'cannot be listed' }] };
  const items: Item[] = [];
  const unreadable: Unreadable[] = [];
  for (const name of names) {
    const file = join(path, name) as AbsolutePath;
    const text = ports.fs.read(file);
    const item = text.kind === 'text' ? parse(text.text) : 'cannot be read';
    if (typeof item === 'string') unreadable.push({ file, problem: item });
    else items.push(item);
  }
  return { items, unreadable };
}

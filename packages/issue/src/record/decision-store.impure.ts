import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { dataFolder } from './data-folder.pure.ts';
import { decisionFrom, intentFrom } from './decision-json.pure.ts';
import type { DecisionStore, Intent, Unreadable } from './decision.types.ts';

const SUFFIX = '.json';

type StorePorts = Pick<Ports, 'fs' | 'machine'>;

type Made = Pick<Intent, 'id' | 'time' | 'ticket'>;

interface Saved {
  readonly item: Made;
  readonly name?: string;
}

interface Folder<Item extends Made> {
  readonly path: AbsolutePath;
  readonly parse: (text: string) => Item | string;
}

interface Read<Item> {
  readonly items: readonly Item[];
  readonly unreadable: readonly Unreadable[];
}

function save({ fs }: StorePorts, folder: AbsolutePath, { item, name = item.id }: Saved): void {
  const file = join(folder, `${item.time.replaceAll(':', '-')}-${item.ticket}-${name}${SUFFIX}`) as AbsolutePath;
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

function read<Item extends Made>(ports: StorePorts, { path, parse }: Folder<Item>): Read<Item> {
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
  return { items: items.sort((left, right) => Date.parse(left.time) - Date.parse(right.time)), unreadable };
}

export function decisionStore(ports: StorePorts, repository: string): DecisionStore {
  const decisions = { path: dataFolder(ports.machine, repository, 'decisions'), parse: decisionFrom };
  const intents = { path: dataFolder(ports.machine, repository, 'intents'), parse: intentFrom };
  return {
    intend: (item) => save(ports, intents.path, { item, name: item.move?.begun ? `${item.id}-begun` : item.id }),
    save: (item) => save(ports, decisions.path, { item }),
    read() {
      const made = read(ports, decisions);
      const meant = read(ports, intents);
      return { decisions: made.items, intents: meant.items, unreadable: [...made.unreadable, ...meant.unreadable] };
    },
  };
}

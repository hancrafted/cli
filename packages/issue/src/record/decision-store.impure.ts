import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { decisionFrom, intentFrom } from './decision-json.pure.ts';
import type { DecisionStore, Intent, Unreadable } from './decision.types.ts';

const SUFFIX = '.json';

type StorePorts = Pick<Ports, 'fs' | 'machine'>;

type Made = Pick<Intent, 'id' | 'time' | 'ticket'>;

interface Folder<Item extends Made> {
  readonly path: AbsolutePath;
  readonly parse: (text: string) => Item | string;
}

interface Read<Item> {
  readonly items: readonly Item[];
  readonly unreadable: readonly Unreadable[];
}

function folderOf({ machine }: StorePorts, repository: string, name: string): AbsolutePath {
  return join(machine.dataDirectory, 'issue', repository.replace('/', '--'), name) as AbsolutePath;
}

function save({ fs }: StorePorts, folder: AbsolutePath, item: Made): void {
  const file = join(folder, `${item.time.replaceAll(':', '-')}-${item.ticket}-${item.id}${SUFFIX}`) as AbsolutePath;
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
  const decisions = { path: folderOf(ports, repository, 'decisions'), parse: decisionFrom };
  const intents = { path: folderOf(ports, repository, 'intents'), parse: intentFrom };
  return {
    intend: (intent) => save(ports, intents.path, intent),
    save: (decision) => save(ports, decisions.path, decision),
    read() {
      const made = read(ports, decisions);
      const meant = read(ports, intents);
      return { decisions: made.items, intents: meant.items, unreadable: [...made.unreadable, ...meant.unreadable] };
    },
  };
}

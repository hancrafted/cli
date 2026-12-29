import { join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import { decisionFrom } from './decision-json.pure.ts';
import type { Decision, DecisionStore, Records, Unreadable } from './decision.types.ts';

const SUFFIX = '.json';

type StorePorts = Pick<Ports, 'fs' | 'machine'>;

function folderOf({ machine }: StorePorts, repository: string): AbsolutePath {
  return join(machine.stateDirectory, 'issue', repository.replace('/', '--'), 'decisions') as AbsolutePath;
}

function save(ports: StorePorts, folder: AbsolutePath, decision: Decision): void {
  const name = `${decision.time.replaceAll(':', '-')}-${decision.ticket}-${ports.machine.randomId()}${SUFFIX}`;
  const temporary = join(folder, `${name}.tmp`) as AbsolutePath;
  ports.fs.makeDirectory(folder, false);
  ports.fs.write(temporary, `${JSON.stringify(decision)}\n`);
  ports.fs.rename(temporary, join(folder, name) as AbsolutePath);
}

function read({ fs }: StorePorts, folder: AbsolutePath): Records {
  const decisions: Decision[] = [];
  const unreadable: Unreadable[] = [];
  const names = (fs.list(folder) ?? []).map(({ name }) => name).filter((name) => name.endsWith(SUFFIX));
  for (const name of names) {
    const file = join(folder, name) as AbsolutePath;
    const text = fs.read(file);
    const decision = text.kind === 'text' ? decisionFrom(text.text) : 'cannot be read';
    if (typeof decision === 'string') unreadable.push({ file, problem: decision });
    else decisions.push(decision);
  }
  return { decisions: decisions.sort((left, right) => left.time.localeCompare(right.time)), unreadable };
}

export function decisionStore(ports: StorePorts, repository: string): DecisionStore {
  const folder = folderOf(ports, repository);
  return { save: (decision) => save(ports, folder, decision), read: () => read(ports, folder) };
}

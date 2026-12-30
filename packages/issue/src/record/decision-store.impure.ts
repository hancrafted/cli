import type { AbsolutePath } from '@hancrafted/kernel';
import { dataFolder } from './data-folder.pure.ts';
import { decisionFrom, intentFrom } from './decision-json.pure.ts';
import type { DecisionStore, Intent } from './decision.types.ts';
import { readRecords, saveRecord } from './record-folder.impure.ts';
import type { StorePorts } from './record-folder.types.ts';

type Made = Pick<Intent, 'id' | 'time' | 'ticket'>;

const oldestFirst = <Item extends Made>(items: readonly Item[]): readonly Item[] =>
  items.toSorted((left, right) => Date.parse(left.time) - Date.parse(right.time));

export function decisionStore(ports: StorePorts, repository: string): DecisionStore {
  const decisions = { path: dataFolder(ports.machine, repository, 'decisions'), parse: decisionFrom };
  const intents = { path: dataFolder(ports.machine, repository, 'intents'), parse: intentFrom };
  const save = (folder: AbsolutePath, item: Made, name: string) =>
    saveRecord(ports, { folder, name: `${item.time}-${item.ticket}-${name}`, item });
  return {
    intend: (item) => save(intents.path, item, item.move?.begun ? `${item.id}-begun` : item.id),
    save: (item) => save(decisions.path, item, item.id),
    read() {
      const made = readRecords(ports, decisions);
      const meant = readRecords(ports, intents);
      return {
        decisions: oldestFirst(made.items),
        intents: oldestFirst(meant.items),
        unreadable: [...made.unreadable, ...meant.unreadable],
      };
    },
  };
}

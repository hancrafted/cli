import { dataFolder } from '../record/data-folder.pure.ts';
import { readRecords, saveRecord } from '../record/record-folder.impure.ts';
import type { StorePorts } from '../record/record-folder.types.ts';
import { entryFrom } from './ledger-json.pure.ts';
import type { Ledger } from './ledger.types.ts';

export function ledgerOf(ports: StorePorts, project: string): Ledger {
  const folder = dataFolder(ports.machine, project, 'standings');
  return {
    read() {
      const { items, unreadable } = readRecords(ports, { path: folder, parse: entryFrom });
      return { entries: items, unreadable };
    },
    write(item) {
      const name = `${item.at}-${item.kind}-${ports.machine.randomId()}`;
      saveRecord(ports, { folder, name, item });
    },
  };
}

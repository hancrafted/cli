import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { KeptEvents } from '../ticket/reader.types.ts';
import { dataFolder } from './data-folder.pure.ts';
import { keptFrom, keptText } from './kept-events-json.pure.ts';
import type { StorePorts } from './record-folder.types.ts';

export function keptEvents({ fs, machine }: StorePorts, repository: string): KeptEvents {
  const folder = dataFolder(machine, repository, 'events');
  const fileOf = (id: string) => join(folder, `${id}.json`) as AbsolutePath;
  return {
    read(id) {
      const read = fs.read(fileOf(id));
      return read.kind === 'text' ? keptFrom(read.text, id) : undefined;
    },
    save(id, item) {
      try {
        fs.makeDirectory(folder, false);
        fs.write(fileOf(id), keptText(id, item));
      } catch {
        return;
      }
    },
  };
}

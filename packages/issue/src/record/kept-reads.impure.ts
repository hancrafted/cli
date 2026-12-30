import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import type { ShapeCheck } from '../config/shape.types.ts';
import type { Kept, KeptReads, ReadAt } from '../ticket/reader.types.ts';
import { dataFolder } from './data-folder.pure.ts';
import { EVENTS_FILE, keptFrom, keptText, SKILL_ACTS_FILE } from './kept-reads-json.pure.ts';
import type { StorePorts } from './record-folder.types.ts';

function keptIn<Item extends ReadAt>({ fs }: StorePorts, folder: string, file: ShapeCheck): Kept<Item> {
  const fileOf = (id: string) => join(folder, `${id}.json`) as AbsolutePath;
  return {
    read(id) {
      const read = fs.read(fileOf(id));
      return read.kind === 'text' ? keptFrom<Item>(read.text, id, file) : undefined;
    },
    save(id, item) {
      try {
        fs.makeDirectory(folder as AbsolutePath, false);
        fs.write(fileOf(id), keptText(id, item));
      } catch {
        return;
      }
    },
  };
}

export const keptReads = (ports: StorePorts, repository: string): KeptReads => ({
  events: keptIn(ports, dataFolder(ports.machine, repository, 'events'), EVENTS_FILE),
  skillActs: keptIn(ports, dataFolder(ports.machine, repository, 'skill-acts'), SKILL_ACTS_FILE),
});

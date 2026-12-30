import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';
import { fileEntries } from './file-entries.pure.ts';
import type { FileEntry, FileFormat, FileSource } from './ticket-file.types.ts';

const GH_FORMAT: FileFormat = { waitingLabel: '' };

function ticketsIn(fs: Fs, file: AbsolutePath): readonly unknown[] {
  const read = fs.read(file);
  if (read.kind !== 'text') throw new Error(`cannot read the ticket file ${file}`);
  let document: unknown;
  try {
    document = JSON.parse(read.text);
  } catch (error) {
    throw new Error(`the ticket file ${file} is not valid JSON`, { cause: error });
  }
  if (!Array.isArray(document)) throw new Error(`the ticket file ${file} must hold a JSON array`);
  return document;
}

export function fileTicketSource(
  { fs }: Pick<Ports, 'fs'>,
  file: AbsolutePath,
  format: FileFormat = GH_FORMAT,
): FileSource {
  const entries = (): readonly FileEntry[] => fileEntries(ticketsIn(fs, file), format);
  return {
    entries,
    async read(id) {
      const found = entries().find((entry) => entry.id === id);
      if (found === undefined) throw new Error(`there is no ticket ${id} in ${file}`);
      if ('problem' in found) throw new Error(found.problem);
      return found.ticket;
    },
  };
}

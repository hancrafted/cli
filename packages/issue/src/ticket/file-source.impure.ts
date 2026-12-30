import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';
import type { TicketFileMapping } from '../config/config.types.ts';
import { repeatedKeyProblems } from '../text/repeated-keys.pure.ts';
import { fileEntries } from './file-entries.pure.ts';
import type { FileEntry, FileSource } from './ticket-file.types.ts';

function ticketsIn(fs: Fs, file: AbsolutePath): readonly unknown[] {
  const read = fs.read(file);
  if (read.kind !== 'text') throw new Error(`cannot read the ticket file ${file}`);
  let document: unknown;
  try {
    document = JSON.parse(read.text);
  } catch (error) {
    throw new Error(`the ticket file ${file} is not valid JSON`, { cause: error });
  }
  const [repeated, ...others] = repeatedKeyProblems(read.text, file);
  if (repeated !== undefined) {
    const more = others.length === 0 ? '' : `, and ${others.length} more such keys`;
    throw new Error(`the ticket file ${repeated}${more}`);
  }
  if (!Array.isArray(document)) throw new Error(`the ticket file ${file} must hold a JSON array`);
  return document;
}

export function fileTicketSource(
  { fs }: Pick<Ports, 'fs'>,
  file: AbsolutePath,
  mapping?: TicketFileMapping,
): FileSource {
  const entries = (): readonly FileEntry[] => fileEntries(ticketsIn(fs, file), mapping);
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

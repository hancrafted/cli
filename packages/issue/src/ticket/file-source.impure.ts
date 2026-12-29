import type { AbsolutePath, Fs, Ports } from '@hancrafted/kernel';
import { numberOf, ticketFrom } from './ticket-json.pure.ts';
import type { TicketSource } from './ticket.types.ts';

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

export function fileTicketSource({ fs }: Pick<Ports, 'fs'>, file: AbsolutePath): TicketSource {
  return {
    async read(id) {
      const found = ticketsIn(fs, file).find((ticket) => numberOf(ticket) === Number(id));
      if (found === undefined) throw new Error(`there is no ticket ${id} in ${file}`);
      return ticketFrom(found, id);
    },
  };
}

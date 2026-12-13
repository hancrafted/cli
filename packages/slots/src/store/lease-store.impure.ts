import { join } from 'node:path';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { LeaseRecord, TicketRecord } from '../pool/pool.types.ts';
import { decodeLease, decodeTicket, encode } from './record-codec.pure.ts';

const RECORD_SUFFIX = '.json';

export interface LeaseStore {
  leases(): LeaseRecord[];
  tickets(): TicketRecord[];
  putLease(record: LeaseRecord): void;
  putTicket(record: TicketRecord): void;
  removeLease(id: string): void;
  removeTicket(id: string): void;
}

function readAll<T>(fs: Fs, folder: AbsolutePath, decode: (text: string) => T | undefined): T[] {
  const entries = fs.list(folder) ?? [];
  const records = entries
    .filter((entry) => entry.kind === 'file' && entry.name.endsWith(RECORD_SUFFIX))
    .map((entry) => fs.read(join(folder, entry.name) as AbsolutePath));
  return records
    .flatMap((read) => (read.kind === 'text' ? [decode(read.text)] : []))
    .filter((record) => record !== undefined);
}

export function leaseStore(fs: Fs, root: AbsolutePath): LeaseStore {
  const leaseFolder = join(root, 'leases') as AbsolutePath;
  const ticketFolder = join(root, 'tickets') as AbsolutePath;
  const fileOf = (folder: AbsolutePath, id: string) => join(folder, `${id}${RECORD_SUFFIX}`) as AbsolutePath;
  let ready = false;
  const write = (folder: AbsolutePath, id: string, text: string): void => {
    if (!ready) {
      fs.makeDirectory(leaseFolder, false);
      fs.makeDirectory(ticketFolder, false);
      ready = true;
    }
    fs.write(fileOf(folder, id), text);
  };
  return {
    leases: () => readAll(fs, leaseFolder, decodeLease),
    tickets: () => readAll(fs, ticketFolder, decodeTicket),
    putLease: (record) => write(leaseFolder, record.id, encode(record)),
    putTicket: (record) => write(ticketFolder, record.id, encode(record)),
    removeLease: (id) => fs.remove(fileOf(leaseFolder, id)),
    removeTicket: (id) => fs.remove(fileOf(ticketFolder, id)),
  };
}

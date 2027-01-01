import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import type { LeaseStore } from './lease-store.types.ts';
import { decodeLease, decodeTicket, encode } from './record-codec.pure.ts';

const RECORD_SUFFIX = '.json';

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
    hasLease: (id) => fs.kindOf(fileOf(leaseFolder, id), false) === 'file',
    removeLease: (id) => fs.remove(fileOf(leaseFolder, id)),
    removeTicket: (id) => fs.remove(fileOf(ticketFolder, id)),
  };
}

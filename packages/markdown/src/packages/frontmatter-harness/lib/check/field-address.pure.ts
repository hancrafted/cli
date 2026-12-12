import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { AddressResolution, AddressSite, FrontmatterMapping } from './check.types.ts';

const ENTRY_MARKER = '[].';

const KEY_SEPARATOR = '.';

function isUnwritten(value: unknown): boolean {
  return value === undefined || value === null;
}

function siteIn(container: FrontmatterMapping, leaf: string, field: string): AddressSite {
  const present = Object.hasOwn(container, leaf);
  return { field, present, value: present ? container[leaf] : undefined };
}

function sitesAcross(entries: readonly unknown[], leaf: string, container: string): AddressResolution {
  const sites = entries.map((entry, index) => {
    const field = `${container}[${index}].${leaf}`;
    if (!isMapping(entry)) return { field, present: false, value: undefined };
    return siteIn(entry, leaf, field);
  });
  return { kind: 'sites', sites };
}

export function resolveAddress(address: string, data: FrontmatterMapping): AddressResolution {
  const entryAt = address.indexOf(ENTRY_MARKER);
  if (entryAt !== -1) {
    const container = address.slice(0, entryAt);
    const leaf = address.slice(entryAt + ENTRY_MARKER.length);
    const held = data[container];
    if (isUnwritten(held)) return { kind: 'vacuous' };
    if (!Array.isArray(held)) return { kind: 'shape-mismatch' };
    return sitesAcross(held, leaf, container);
  }

  const keyAt = address.indexOf(KEY_SEPARATOR);
  if (keyAt === -1) return { kind: 'sites', sites: [siteIn(data, address, address)] };

  const container = address.slice(0, keyAt);
  const leaf = address.slice(keyAt + KEY_SEPARATOR.length);
  const held = data[container];
  if (isUnwritten(held)) return { kind: 'sites', sites: [{ field: address, present: false, value: undefined }] };
  if (!isMapping(held)) return { kind: 'shape-mismatch' };
  return { kind: 'sites', sites: [siteIn(held, leaf, address)] };
}

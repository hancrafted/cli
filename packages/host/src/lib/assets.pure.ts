import type { AssetId } from '@hancrafted/kernel';

export function unknownAsset(id: string): Error {
  return new Error(`unknown asset '${id}'`);
}

export function staysInside(id: string): boolean {
  return id !== '' && !id.startsWith('/') && !id.includes('\\') && !id.split('/').includes('..');
}

const byCodePoint = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0);

export function idsUnder(ids: Iterable<string>, prefix: string): readonly AssetId[] {
  return [...ids].filter((id) => id.startsWith(prefix)).sort(byCodePoint) as AssetId[];
}

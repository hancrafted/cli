import type { Format } from '../section/constraints.types.ts';

const DATETIME = /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/;

const URI = /^\S+$/;

const ACTOR_COLON = /^(?:human|process):\S+$/;

const ACTOR_SLASH = /^(?!human\/|process\/)[^\s/]+\/[^\s/]+$/;

export function matchesFormat(format: Format, value: string): boolean {
  if (format === 'datetime') return DATETIME.test(value);
  if (format === 'uri') return URI.test(value);
  return ACTOR_COLON.test(value) || ACTOR_SLASH.test(value);
}

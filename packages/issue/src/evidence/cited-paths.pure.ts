import { isRecord, valueAt } from '../config/shape.pure.ts';

export const TICKET_SOURCE = 'ticket';

const UNSAFE = /[\p{Cc}\p{Bidi_Control}\\]/u;

const LEFT_OR_HIDDEN: readonly string[] = ['', '.', '..'];

export function isPathInside(path: unknown): path is string {
  if (typeof path !== 'string' || UNSAFE.test(path)) return false;
  const segments = path.split('/');
  return segments[0]?.toLowerCase() !== '.git' && !segments.some((segment) => LEFT_OR_HIDDEN.includes(segment));
}

export function citedPaths(evidence: unknown): readonly string[] {
  if (!isRecord(evidence)) return [];
  const source = valueAt(evidence.wanted, 'source');
  const wanted = source === TICKET_SOURCE ? undefined : source;
  return [...new Set([wanted, valueAt(evidence.contradiction, 'path')].filter(isPathInside))];
}

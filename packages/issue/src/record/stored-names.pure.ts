import { isRecord, valueAt } from '../config/shape.pure.ts';

function guardNamed(move: unknown): unknown {
  if (!isRecord(move) || !Object.hasOwn(move, 'when') || Object.hasOwn(move, 'guard')) return move;
  const { when, ...rest } = move;
  return { ...rest, guard: when };
}

export function intentAsRead(document: unknown): unknown {
  const move = valueAt(document, 'move');
  return isRecord(document) && move !== undefined ? { ...document, move: guardNamed(move) } : document;
}

export function decisionAsRead(document: unknown): unknown {
  const written = valueAt(document, 'written');
  return isRecord(document) && isRecord(written) ? { ...document, written: intentAsRead(written) } : document;
}

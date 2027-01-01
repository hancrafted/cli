import { isRecord } from '../catalog/guards.pure.ts';
import { InvalidCall } from './invalid-call.pure.ts';

export function parseJsonObject(text: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InvalidCall(`${label} is not valid JSON`);
  }
  if (!isRecord(parsed)) throw new InvalidCall(`${label} is not a JSON object`);
  return parsed;
}

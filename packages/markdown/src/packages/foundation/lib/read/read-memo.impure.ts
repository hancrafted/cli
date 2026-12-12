import { absoluteHostPath, normaliseHostPath, readHostFile } from '../platform/node-host.impure.ts';
import type { FileRead } from './file-read.types.ts';
import { fileReadFor } from './read-outcome.pure.ts';

const answered = new Map<string, FileRead>();

export function rememberedRead(location: string): FileRead {
  const normalised = normaliseHostPath(location);
  const key = absoluteHostPath(normalised);
  const remembered = answered.get(key);
  if (remembered !== undefined) return remembered;

  const answer = fileReadFor(normalised, readHostFile(normalised));
  answered.set(key, answer);
  return answer;
}

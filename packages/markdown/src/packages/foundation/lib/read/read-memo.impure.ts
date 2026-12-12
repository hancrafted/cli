import { normaliseHostPath, readHostFile } from '../platform/node-host.impure.ts';
import type { FileRead } from './file-read.types.ts';
import { fileReadFor } from './read-outcome.pure.ts';

const answered = new Map<string, FileRead>();

export function rememberedRead(location: string): FileRead {
  const normalised = normaliseHostPath(location);
  const remembered = answered.get(normalised);
  if (remembered !== undefined) return remembered;

  const answer = fileReadFor(normalised, readHostFile(normalised));
  answered.set(normalised, answer);
  return answer;
}

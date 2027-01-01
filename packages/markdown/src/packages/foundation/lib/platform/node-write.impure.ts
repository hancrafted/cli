import { randomUUID } from 'node:crypto';
import { chmodSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { absoluteHostPath } from './node-host.impure.ts';

function succeeds(effect: () => void): boolean {
  try {
    effect();
    return true;
  } catch {
    return false;
  }
}

export function removeHostFile(location: string): void {
  succeeds(() => rmSync(absoluteHostPath(location), { force: true }));
}

export function stageHostSibling(location: string, text: string): string | undefined {
  const target = absoluteHostPath(location);
  const temporary = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`);
  const stagedWhole = succeeds(() => {
    writeFileSync(temporary, text, { flag: 'wx' });
    const existing = statSync(target, { throwIfNoEntry: false });
    if (existing !== undefined) chmodSync(temporary, existing.mode);
  });
  if (stagedWhole) return temporary;
  removeHostFile(temporary);
  return undefined;
}

export function renameHostFile(from: string, to: string): boolean {
  return succeeds(() => renameSync(absoluteHostPath(from), absoluteHostPath(to)));
}

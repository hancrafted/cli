import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import { CONTRACT_FILE, LEARNINGS_HOME, LEGACY_CONTRACT_FILE, LEGACY_LEARNINGS_HOME } from './learnings.pure.ts';

export function moveLegacyHome(root: string): void {
  const legacy = path.join(root, LEGACY_LEARNINGS_HOME);
  const home = path.join(root, LEARNINGS_HOME);
  if (!existsSync(legacy) || existsSync(home)) return;
  mkdirSync(path.dirname(home), { recursive: true });
  renameSync(legacy, home);
  const oldContract = path.join(home, LEGACY_CONTRACT_FILE);
  if (existsSync(oldContract)) renameSync(oldContract, path.join(home, CONTRACT_FILE));
}

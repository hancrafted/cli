import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';

import { CONFIG_PATH, CONTRACT_PATH, HOME_PATH, OLD_HOME_PATH } from './plan.pure.ts';

const OLD_CONTRACT_NAME = 'README.md';

const tracked = (root: string, relative: string): boolean =>
  execFileSync('git', ['ls-files', '--', relative], { cwd: root, encoding: 'utf8' }).trim() !== '';

function moveKeepingHistory(root: string, from: string, to: string): void {
  if (tracked(root, from)) execFileSync('git', ['mv', from, to], { cwd: root, stdio: 'ignore' });
  else renameSync(path.join(root, from), path.join(root, to));
}

export function moveOldHome(root: string): boolean {
  if (!existsSync(path.join(root, OLD_HOME_PATH))) return false;
  if (existsSync(path.join(root, HOME_PATH)))
    throw new Error(`both ${OLD_HOME_PATH}/ and ${HOME_PATH}/ exist; merge them by hand, then rerun`);
  mkdirSync(path.dirname(path.join(root, HOME_PATH)), { recursive: true });
  moveKeepingHistory(root, OLD_HOME_PATH, HOME_PATH);
  const oldContract = `${HOME_PATH}/${OLD_CONTRACT_NAME}`;
  if (existsSync(path.join(root, oldContract))) moveKeepingHistory(root, oldContract, CONTRACT_PATH);
  return true;
}

export function failAtOldHome(here: string): void {
  if (!existsSync(path.join(here, OLD_HOME_PATH, 'config.yml')) || existsSync(path.join(here, CONFIG_PATH))) return;
  console.log(
    `✖ the home is at the old path ${OLD_HOME_PATH}/: run --migrate to move it to ${HOME_PATH}/, commit, then rerun`,
  );
  process.exit(1);
}

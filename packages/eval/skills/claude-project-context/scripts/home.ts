import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { CONFIG_PATH, HOME_PATH, OLD_HOME_PATH } from './plan.pure.ts';

export function moveOldHome(root: string): boolean {
  const oldHome = path.join(root, OLD_HOME_PATH);
  if (!existsSync(oldHome)) return false;
  const newHome = path.join(root, HOME_PATH);
  const names = readdirSync(oldHome).filter((name) => name !== 'README.md');
  const clash = names.find((name) => existsSync(path.join(newHome, name)));
  if (clash !== undefined)
    throw new Error(`both ${OLD_HOME_PATH}/${clash} and ${HOME_PATH}/${clash} exist; merge them by hand, then rerun`);
  mkdirSync(newHome, { recursive: true });
  for (const name of names) renameSync(path.join(oldHome, name), path.join(newHome, name));
  rmSync(oldHome, { recursive: true, force: true });
  return true;
}

export function failAtOldHome(here: string): void {
  if (!existsSync(path.join(here, OLD_HOME_PATH, 'config.yml')) || existsSync(path.join(here, CONFIG_PATH))) return;
  console.log(
    `✖ the home is at the old path ${OLD_HOME_PATH}/: run --migrate to move it to ${HOME_PATH}/, commit, then rerun`,
  );
  process.exit(1);
}

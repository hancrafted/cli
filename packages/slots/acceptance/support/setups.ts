import { mkdirSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { type Hardware, hardwareVariables } from './shared-machine.ts';

const computer =
  (hardware: Hardware): Setup =>
  () =>
    hardwareVariables(hardware);

const absoluteLink =
  (path: string, target: string): Setup =>
  (project) => {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    symlinkSync(join(project, target), join(project, path));
  };

const setups: Readonly<Record<string, Setup>> = {
  '1 core': computer({ cores: 1 }),
  '2 cores': computer({ cores: 2 }),
  '4 cores': computer({ cores: 4 }),
  '10 cores': computer({ cores: 10 }),
  '16 cores': computer({ cores: 16 }),
  '16 cores that are 90 % busy': computer({ cores: 16, idlePercent: 10 }),
  'config/hancrafted/config.json is an absolute link to dotfiles/hancrafted.json': absoluteLink(
    'config/hancrafted/config.json',
    'dotfiles/hancrafted.json',
  ),
};

export const support = { setups };

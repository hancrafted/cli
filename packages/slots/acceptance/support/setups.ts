import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { type Hardware, hardwareVariables } from './shared-machine.ts';

const computer =
  (hardware: Hardware): Setup =>
  () =>
    hardwareVariables(hardware);

const setups: Readonly<Record<string, Setup>> = {
  '1 core': computer({ cores: 1 }),
  '2 cores': computer({ cores: 2 }),
  '4 cores': computer({ cores: 4 }),
  '16 cores': computer({ cores: 16 }),
  '16 cores that are 90 % busy': computer({ cores: 16, idlePercent: 10 }),
};

export const support = { setups };

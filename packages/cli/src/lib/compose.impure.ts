import { createAdrCommand } from '@hancrafted/adr';
import { createEvalCommand } from '@hancrafted/eval';
import { createInitCommand, createUpdateCommand } from '@hancrafted/init';
import type { AbsolutePath, Command, CommandName, Ports, SlotPool } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';
import { slotPool } from '@hancrafted/slots';
import { createVerifyCommand } from '@hancrafted/verify';
import { evalSettingsOf } from './eval-settings.pure.ts';
import { INHERITED_LEASE_VARIABLE, parseInheritedLease } from './inherited-lease.pure.ts';
import { leasePool } from './lease-pool.impure.ts';
import { readSlotsSetting } from './slots-setting.impure.ts';
import { slotCapacity, slotsEnabled } from './slots-setting.pure.ts';
import { unboundedPool } from './unbounded-pool.impure.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

interface Context {
  readonly ports: Ports;
  readonly slots: SlotPool;
}

type Factories = { readonly [Name in CommandName]: (context: Context) => Command & { readonly name: Name } };

const FACTORIES: Factories = {
  markdown: () => ({ ...createMarkdownCommand(), name: 'markdown' }),
  init: ({ ports }) => ({ ...createInitCommand(ports, { version: HANCRAFTED_VERSION }), name: 'init' }),
  update: ({ ports }) => ({ ...createUpdateCommand(ports, { version: HANCRAFTED_VERSION }), name: 'update' }),
  eval: ({ ports, slots }) => ({
    ...createEvalCommand({ ...ports, slots }, evalSettingsOf(ports.machine.variables)),
    name: 'eval',
  }),
  adr: ({ ports }) => ({ ...createAdrCommand(ports), name: 'adr' }),
  verify: ({ ports, slots }) => ({ ...createVerifyCommand({ ...ports, slots }), name: 'verify' }),
};

function poolFor(ports: Ports, cwd: AbsolutePath): SlotPool {
  const { machine } = ports;
  const unbounded = unboundedPool(ports);
  const enabled = slotsEnabled(machine, readSlotsSetting(ports.fs, cwd));
  return leasePool({
    inherited: parseInheritedLease(machine.variables[INHERITED_LEASE_VARIABLE]),
    machine: enabled ? slotPool(ports, slotCapacity(machine.variables, machine.cores)) : unbounded,
    unbounded,
  });
}

export function compose(ports: Ports, cwd: AbsolutePath): readonly Command[] {
  const context = { ports, slots: poolFor(ports, cwd) };
  return Object.values(FACTORIES).map((create) => create(context));
}

import { createAdrCommand } from '@hancrafted/adr';
import { createEvalCommand } from '@hancrafted/eval';
import { createInitCommand, createUpdateCommand } from '@hancrafted/init';
import type { AbsolutePath, Command, CommandName, Ports, SlotPool } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';
import { slotPool } from '@hancrafted/slots';
import { createVerifyCommand, type VerifySettings } from '@hancrafted/verify';
import { evalSettingsOf } from './eval-settings.pure.ts';
import { INHERITED_LEASE_VARIABLE, parseInheritedLease } from './inherited-lease.pure.ts';
import { leasePool } from './lease-pool.impure.ts';
import { describeSlotProfile, slotProfileOf } from './slot-profile.pure.ts';
import { readHarnessConfig, readUserSettings } from './slots-setting.impure.ts';
import { slotCapacity, slotsEnabled, slotsSettingOf } from './slots-setting.pure.ts';
import { unboundedPool } from './unbounded-pool.impure.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

interface Context {
  readonly ports: Ports;
  readonly slots: SlotPool;
  readonly verifySettings: VerifySettings;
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
  verify: ({ ports, slots, verifySettings }) => ({
    ...createVerifyCommand({ ...ports, slots }, verifySettings),
    name: 'verify',
  }),
};

function slotsFor(ports: Ports, cwd: AbsolutePath): Pick<Context, 'slots' | 'verifySettings'> {
  const { machine } = ports;
  const config = readHarnessConfig(ports.fs, cwd);
  const enabled = slotsEnabled(machine, slotsSettingOf(config));
  const settings = readUserSettings(ports.fs, machine.configDirectory);
  const selection = slotProfileOf(settings.values, machine.variables.HANCRAFTED_SLOT_PROFILE);
  const { cpuPercent, pushReserve } = selection.profile;
  const capacity = slotCapacity(machine.variables, machine.cores, cpuPercent);
  const unbounded = unboundedPool(ports);
  const slots = leasePool({
    inherited: parseInheritedLease(machine.variables[INHERITED_LEASE_VARIABLE]),
    machine: enabled ? slotPool(ports, { capacity, pushReserve }) : unbounded,
    unbounded,
  });
  const stepSizes = enabled ? selection.profile : undefined;
  const statusNotes = describeSlotProfile(selection, enabled, settings);
  return { slots, verifySettings: { stepSizes, statusNotes } };
}

export function compose(ports: Ports, cwd: AbsolutePath): readonly Command[] {
  const context = { ports, ...slotsFor(ports, cwd) };
  return Object.values(FACTORIES).map((create) => create(context));
}

import { join } from 'node:path';

import { type ConfigText, createAdrCommand } from '@hancrafted/adr';
import { editConfig } from '@hancrafted/config';
import { agentLaunchSettingsOf, createEvalCommand, type EvalSettings } from '@hancrafted/evals';
import { hostAgentHarness } from '@hancrafted/host';
import { askChoice, createInitCommand, createUpdateCommand } from '@hancrafted/init';
import type { AbsolutePath, Command, CommandName, Ports, SlotPool } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';
import { createSlotCommand, slotPool, slotSettings } from '@hancrafted/slots';
import { createVerifyCommand, type VerifySettings } from '@hancrafted/verify';

import type { CallSettings } from './compose.types.ts';
import { evalSettingsOf } from './eval-settings.pure.ts';
import { INHERITED_LEASE_VARIABLE, parseInheritedLease } from './inherited-lease.pure.ts';
import { leasePool } from './lease-pool.impure.ts';
import { configTextAt, readOldFile } from './project-config.impure.ts';
import { unboundedPool } from './unbounded-pool.impure.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

interface Context {
  readonly settings: CallSettings & { readonly configText: ConfigText };
  readonly ports: Ports;
  readonly slots: SlotPool;
  readonly verifySettings: VerifySettings;
  readonly slotCommandSettings: Parameters<typeof createSlotCommand>[1];
}

type Factories = { readonly [Name in CommandName]: (context: Context) => Command & { readonly name: Name } };

function evalCommand(ports: Ports, slots: SlotPool, settings: EvalSettings) {
  const agentHarness = hostAgentHarness(ports, agentLaunchSettingsOf(settings));
  return createEvalCommand({ ...ports, slots, agentHarness }, settings);
}

const FACTORIES: Factories = {
  markdown: ({ settings }) => ({ ...createMarkdownCommand(settings.markdown), name: 'markdown' }),
  init: ({ ports }) => ({ ...createInitCommand(ports, { version: HANCRAFTED_VERSION }), name: 'init' }),
  update: ({ ports }) => ({ ...createUpdateCommand(ports, { version: HANCRAFTED_VERSION }), name: 'update' }),
  evals: ({ ports, slots }) => ({
    ...evalCommand(ports, slots, evalSettingsOf(ports.machine.variables)),
    name: 'evals',
  }),
  adr: ({ ports, settings: { adr, configText } }) => ({
    ...createAdrCommand(ports, { packs: adr?.packs, config: configText, editConfig }),
    name: 'adr',
  }),
  verify: ({ ports, slots, verifySettings, settings }) => ({
    ...createVerifyCommand({ ...ports, slots }, { ...verifySettings, mayStamp: settings.mayStamp }),
    name: 'verify',
  }),
  slot: ({ ports, slotCommandSettings }) => ({ ...createSlotCommand(ports, slotCommandSettings), name: 'slot' }),
};

function askSlotProfile(profiles: readonly { name: string; numbers: string }[], current: string) {
  const options = profiles.map(({ name, numbers }) => ({ value: name, label: `${name}: ${numbers}` }));
  return askChoice('Which slot profile?', options, current);
}

function readSlotSettings({ fs, machine }: Ports, cwd: AbsolutePath, userFile: AbsolutePath) {
  const { HANCRAFTED_SLOTS, HANCRAFTED_SLOT_PROFILE, HANCRAFTED_CPU_SLOTS } = machine.variables;
  return slotSettings({
    machine,
    projectConfig: readOldFile(fs, cwd),
    userFile: { path: userFile, content: fs.read(userFile) },
    overrides: { pool: HANCRAFTED_SLOTS, profile: HANCRAFTED_SLOT_PROFILE, capacity: HANCRAFTED_CPU_SLOTS },
  });
}

function slotsFor(ports: Ports, cwd: AbsolutePath): Omit<Context, 'ports' | 'settings'> {
  const { machine } = ports;
  const userFile = join(machine.configDirectory, 'config.json') as AbsolutePath;
  const { enabled, limits, stepSizes, describe } = readSlotSettings(ports, cwd, userFile);
  const unbounded = unboundedPool(ports);
  const slots = leasePool({
    inherited: parseInheritedLease(machine.variables[INHERITED_LEASE_VARIABLE]),
    machine: enabled ? slotPool(ports, limits) : unbounded,
    unbounded,
  });
  const status = () => describe(slots.snapshot());
  const slotCommandSettings = {
    status,
    file: userFile,
    override: machine.variables.HANCRAFTED_SLOT_PROFILE,
    ask: askSlotProfile,
  };
  return { slots, verifySettings: { stepSizes, status }, slotCommandSettings };
}

export function compose(ports: Ports, cwd: AbsolutePath, settings: CallSettings = {}): readonly Command[] {
  const configText = settings.configText ?? configTextAt(ports.fs, cwd);
  const context = { ports, settings: { ...settings, configText }, ...slotsFor(ports, cwd) };
  return Object.values(FACTORIES).map((create) => create(context));
}

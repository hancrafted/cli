import { createAdrCommand } from '@hancrafted/adr';
import { agentLaunchSettingsOf, createEvalCommand, type EvalSettings } from '@hancrafted/eval';
import { hostAgentHarness, hostCheckWorkshop, keychainPassword } from '@hancrafted/host';
import { askChoice, createInitCommand, createUpdateCommand } from '@hancrafted/init';
import { createIssueCommand } from '@hancrafted/issue';
import type { AbsolutePath, Command, CommandName, Ports, SlotPool } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';
import { createSlotCommand, slotPool } from '@hancrafted/slots';
import { createVerifyCommand, type VerifySettings } from '@hancrafted/verify';
import { evalSettingsOf } from './eval-settings.pure.ts';
import { INHERITED_LEASE_VARIABLE, parseInheritedLease } from './inherited-lease.pure.ts';
import { leasePool } from './lease-pool.impure.ts';
import { describeSlotProfile, slotChoicesOf, slotProfileOf } from './slot-profile.pure.ts';
import { readHarnessConfig, readUserSettings } from './slots-setting.impure.ts';
import { slotCapacity, slotsEnabled, slotsSettingOf } from './slots-setting.pure.ts';
import { describeSnapshot } from './slot-status.pure.ts';
import { unboundedPool } from './unbounded-pool.impure.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

interface Context {
  readonly ports: Ports;
  readonly slots: SlotPool;
  readonly verifySettings: VerifySettings;
  readonly slotSettings: Parameters<typeof createSlotCommand>[1];
}

type Factories = { readonly [Name in CommandName]: (context: Context) => Command & { readonly name: Name } };

function evalCommand(ports: Ports, slots: SlotPool, settings: EvalSettings) {
  const agentHarness = hostAgentHarness(ports, agentLaunchSettingsOf(settings));
  return createEvalCommand({ ...ports, slots, agentHarness }, settings);
}

function issueCommand(ports: Ports) {
  const settings = evalSettingsOf(ports.machine.variables);
  const standIns = agentLaunchSettingsOf({ ...settings, live: true });
  const issuePorts = {
    ...ports,
    agentHarness: hostAgentHarness(ports, standIns),
    checkWorkshop: hostCheckWorkshop(ports),
    scoreHarness: hostAgentHarness(ports, agentLaunchSettingsOf(settings)),
    jev: {
      live: settings.live,
      fetch,
      savedPassword: (entry: Parameters<typeof keychainPassword>[1]) => keychainPassword(ports, entry),
      stopAfter: (milliseconds: number) => AbortSignal.timeout(milliseconds),
    },
  };
  return createIssueCommand(issuePorts, { version: HANCRAFTED_VERSION });
}

const FACTORIES: Factories = {
  markdown: () => ({ ...createMarkdownCommand(), name: 'markdown' }),
  init: ({ ports }) => ({ ...createInitCommand(ports, { version: HANCRAFTED_VERSION }), name: 'init' }),
  update: ({ ports }) => ({ ...createUpdateCommand(ports, { version: HANCRAFTED_VERSION }), name: 'update' }),
  eval: ({ ports, slots }) => ({ ...evalCommand(ports, slots, evalSettingsOf(ports.machine.variables)), name: 'eval' }),
  adr: ({ ports }) => ({ ...createAdrCommand(ports), name: 'adr' }),
  verify: ({ ports, slots, verifySettings }) => ({
    ...createVerifyCommand({ ...ports, slots }, verifySettings),
    name: 'verify',
  }),
  slot: ({ ports, slotSettings }) => ({ ...createSlotCommand(ports, slotSettings), name: 'slot' }),
  issue: ({ ports }) => ({ ...issueCommand(ports), name: 'issue' }),
};

function askSlotProfile(profiles: readonly { name: string; numbers: string }[], current: string) {
  const options = profiles.map(({ name, numbers }) => ({ value: name, label: `${name}: ${numbers}` }));
  return askChoice('Which slot profile?', options, current);
}

function slotsFor(ports: Ports, cwd: AbsolutePath): Omit<Context, 'ports'> {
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
  const notes = describeSlotProfile(selection, enabled, settings);
  const status = () => [...describeSnapshot(slots.snapshot()), ...notes];
  const slotSettings = {
    status,
    file: settings.path,
    choices: () => slotChoicesOf(readUserSettings(ports.fs, machine.configDirectory)),
    override: machine.variables.HANCRAFTED_SLOT_PROFILE,
    ask: askSlotProfile,
  };
  return { slots, verifySettings: { stepSizes, status }, slotSettings };
}

export function compose(ports: Ports, cwd: AbsolutePath): readonly Command[] {
  const context = { ports, ...slotsFor(ports, cwd) };
  return Object.values(FACTORIES).map((create) => create(context));
}

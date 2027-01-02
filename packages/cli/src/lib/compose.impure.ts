import { join } from 'node:path';

import { type ConfigText, createAdrCommand } from '@hancrafted/adr';
import { CONFIG_FILE, editConfig, readUserConfig } from '@hancrafted/config';
import { agentLaunchSettingsOf, createEvalCommand } from '@hancrafted/evals';
import { hostAgentHarness } from '@hancrafted/host';
import { askChoice, createInitCommand, createUpdateCommand } from '@hancrafted/init';
import type { AbsolutePath, Command, CommandName, Ports, SlotPool } from '@hancrafted/kernel';
import { createMarkdownCommand } from '@hancrafted/markdown';
import { createSlotCommand, SLOTS_SECTION, slotPool, slotSettings, USER_SLOTS_SECTION } from '@hancrafted/slots';
import { createVerifyCommand, type ReadSettings, type VerifyCommandSettings } from '@hancrafted/verify';

import type { CallSettings } from './compose.types.ts';
import { evalSettingsOf } from './eval-settings.pure.ts';
import { INHERITED_LEASE_VARIABLE, parseInheritedLease } from './inherited-lease.pure.ts';
import { leasePool } from './lease-pool.impure.ts';
import { markdownReader } from './markdown-reader.impure.ts';
import { configTextOf, sectionsWith } from './project-config.pure.ts';
import { unboundedPool } from './unbounded-pool.impure.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

export const SECTIONS = sectionsWith(SLOTS_SECTION);

interface Context {
  readonly cwd: AbsolutePath;
  readonly settings: CallSettings & { readonly configText: ConfigText };
  readonly ports: Ports;
  readonly slots: SlotPool;
  readonly verifySettings: Omit<VerifyCommandSettings, 'readSettings'>;
  readonly slotCommandSettings: Parameters<typeof createSlotCommand>[1];
}

type Factories = { readonly [Name in CommandName]: (context: Context) => Command & { readonly name: Name } };

function evalCommand(ports: Ports, slots: SlotPool, { evals }: CallSettings) {
  const settings = evalSettingsOf(ports.machine.variables);
  const agentHarness = hostAgentHarness(ports, agentLaunchSettingsOf(settings));
  return createEvalCommand({ ...ports, slots, agentHarness }, settings, evals ?? { suiteFolders: [] });
}

const withoutConfig: ReadSettings = async () => ({ kind: 'refused', lines: ['this call read no config'] });

const NO_CHOICES: NonNullable<CallSettings['init']> = {
  settings: { integrations: undefined, lintRules: undefined, ciBinary: undefined },
  pinnedVersion: undefined,
  baseBranch: undefined,
  zones: {},
  packs: undefined,
  gitHooks: undefined,
  governedFolders: undefined,
  suiteFolders: undefined,
};

const initSetup = ({ init = NO_CHOICES, configText: { path, text } }: Context['settings']) => ({
  version: HANCRAFTED_VERSION,
  config: { ...init, path, text, editConfig },
});

const FACTORIES: Factories = {
  markdown: ({ settings, ports, cwd }) => ({
    ...createMarkdownCommand({ ofCall: settings.markdown, ...markdownReader(ports.fs, cwd, SECTIONS) }),
    name: 'markdown',
  }),
  init: ({ ports, settings }) => ({ ...createInitCommand(ports, initSetup(settings)), name: 'init' }),
  update: ({ ports, settings }) => ({ ...createUpdateCommand(ports, initSetup(settings)), name: 'update' }),
  evals: ({ ports, slots, settings }) => ({ ...evalCommand(ports, slots, settings), name: 'evals' }),
  adr: ({ ports, settings: { adr, configText } }) => ({
    ...createAdrCommand(ports, { packs: adr?.packs, config: configText, editConfig }),
    name: 'adr',
  }),
  verify: ({ ports, slots, verifySettings, settings: { mayStamp, readVerifySettings = withoutConfig } }) => ({
    ...createVerifyCommand({ ...ports, slots }, { ...verifySettings, mayStamp, readSettings: readVerifySettings }),
    name: 'verify',
  }),
  slot: ({ ports, slotCommandSettings }) => ({ ...createSlotCommand(ports, slotCommandSettings), name: 'slot' }),
};

function askSlotProfile(profiles: readonly { name: string; numbers: string }[], current: string) {
  const options = profiles.map(({ name, numbers }) => ({ value: name, label: `${name}: ${numbers}` }));
  return askChoice('Which slot profile?', options, current);
}

function readUserSettings({ fs, machine }: Ports) {
  const path = join(machine.configDirectory, CONFIG_FILE) as AbsolutePath;
  const content = fs.read(path);
  const text = content.kind === 'text' ? content.text : undefined;
  return { ...readUserConfig({ path, content }, USER_SLOTS_SECTION), path, text };
}

function slotsFor(
  ports: Ports,
  { slots: section, say = () => undefined }: CallSettings,
): Omit<Context, 'cwd' | 'ports' | 'settings'> {
  const { machine } = ports;
  const { HANCRAFTED_SLOTS, HANCRAFTED_SLOT_PROFILE, HANCRAFTED_CPU_SLOTS } = machine.variables;
  const settings = slotSettings({
    machine,
    configured: section?.enabled === true,
    user: readUserSettings(ports),
    overrides: { pool: HANCRAFTED_SLOTS, profile: HANCRAFTED_SLOT_PROFILE, capacity: HANCRAFTED_CPU_SLOTS },
  });
  const unbounded = unboundedPool(ports);
  const inherited = parseInheritedLease(machine.variables[INHERITED_LEASE_VARIABLE]);
  const shared = settings.enabled ? slotPool(ports, settings.limits, { pool: unbounded, say }) : unbounded;
  const slots = leasePool({ inherited, machine: shared, unbounded });
  const stepSizes = () => (inherited !== undefined || shared.snapshot().bounded ? settings.stepSizes : undefined);
  const status = () => settings.describe(slots.snapshot(), stepSizes() !== undefined);
  const slotCommandSettings = {
    status,
    userSettings: () => readUserSettings(ports),
    editConfig,
    override: HANCRAFTED_SLOT_PROFILE,
    ask: askSlotProfile,
  };
  return { slots, verifySettings: { stepSizes, status }, slotCommandSettings };
}

export function compose(ports: Ports, cwd: AbsolutePath, settings: CallSettings = {}): readonly Command[] {
  const configText = settings.configText ?? configTextOf(cwd);
  const context = {
    cwd,
    ports,
    settings: { ...settings, configText },
    ...slotsFor(ports, settings),
  };
  return Object.values(FACTORIES).map((create) => create(context));
}

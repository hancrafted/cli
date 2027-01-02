import { join } from 'node:path';

import type { EditedKey } from '@hancrafted/kernel';

import type { Answers, JsonValue } from '../plan/plan.types.ts';
import { UpdateStop } from '../update/update-stop.pure.ts';
import { CONFIG_FILE } from './config-choices.pure.ts';
import type { ConfigChoice, ConfigEdit, EditedConfig } from './config-choices.types.ts';
import type { InitConfig } from './init-config.types.ts';

export function assertOwnConfig({ path }: InitConfig, cwd: string): void {
  if (path === join(cwd, CONFIG_FILE)) return;
  throw new UpdateStop(
    `--config names ${path}, but init and update write ${CONFIG_FILE} of the project. Leave --config out. Nothing was changed.`,
  );
}

function editsBelow(key: EditedKey, value: JsonValue): ConfigEdit[] {
  if (typeof value === 'string' || value === false) return [{ key, value }];
  if (Array.isArray(value)) return [{ key, value: value.filter((item) => typeof item === 'string') }];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([name, below]) => editsBelow([...key, name], below));
}

export function editsOf({ pointer, value }: ConfigChoice): ConfigEdit[] {
  const [, first = '', ...rest] = pointer.split('/');
  return editsBelow([first, ...rest], value);
}

function addedIntegrations({ integrations }: Answers, { settings }: InitConfig): ConfigEdit[] {
  const written = settings.integrations;
  if (written === undefined) return [];
  const added = integrations.filter((id) => !written.includes(id));
  return added.length === 0 ? [] : [{ key: ['init', 'integrations'], value: [...written, ...added] }];
}

function addedPacks({ archgate }: Answers, { text, packs }: InitConfig): ConfigEdit[] {
  const chosen = archgate?.packs ?? [];
  return text === undefined || packs !== undefined || chosen.length === 0
    ? []
    : [{ key: ['adr', 'packs'], value: chosen }];
}

export const choicesBeyond = (answers: Answers, config: InitConfig): ConfigEdit[] => [
  ...addedIntegrations(answers, config),
  ...addedPacks(answers, config),
];

export function editedConfig(
  { text: before = '', editConfig }: InitConfig,
  edits: readonly ConfigEdit[],
): EditedConfig | undefined {
  if (edits.length === 0) return undefined;
  try {
    const text = edits.reduce((current, { key, value }) => editConfig(current, key, value), before);
    return { text, keys: edits.map(({ key }) => key.join('.')) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new UpdateStop(`${CONFIG_FILE}: ${reason}. Nothing was changed.`);
  }
}

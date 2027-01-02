import { join } from 'node:path';

import type { EditConfig, EditedKey } from '@hancrafted/kernel';

import type { Answers, JsonValue } from '../plan/plan.types.ts';
import { UpdateStop } from '../update/update-stop.pure.ts';
import { CONFIG_FILE, DOCUMENT_RULES } from './config-choices.pure.ts';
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

const DOCUMENT_RULES_KEY: EditedKey = ['markdown', 'frontmatter', 'rules'];

export function editsOf({ pointer, value }: ConfigChoice): ConfigEdit[] {
  if (pointer === DOCUMENT_RULES && typeof value === 'string') {
    return [{ key: DOCUMENT_RULES_KEY, value: [], lines: value }];
  }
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

const EMPTY_RULES = 'markdown:\n  frontmatter:\n    rules: []';

function withLines(text: string, lines: string): string {
  const isCrlf = text.includes('\r\n');
  const inOwnBreaks = (own: string): string => (isCrlf ? own.replaceAll('\n', '\r\n') : own);
  const placeholder = inOwnBreaks(EMPTY_RULES);
  const at = text.lastIndexOf(placeholder);
  if (at === -1 || text[at - 1] === ' ') {
    throw new Error(
      'the section markdown cannot be added to this layout; write each section at the start of its own line, or leave the integration markdown out',
    );
  }
  return `${text.slice(0, at)}${inOwnBreaks(lines.trimEnd())}${text.slice(at + placeholder.length)}`;
}

function withEdit(text: string, { key, value, lines }: ConfigEdit, editConfig: EditConfig): string {
  const edited = editConfig(text, key, value);
  return lines === undefined ? edited : withLines(edited, lines);
}

export function editedConfig(
  { text: before = '', editConfig }: InitConfig,
  edits: readonly ConfigEdit[],
): EditedConfig | undefined {
  if (edits.length === 0) return undefined;
  const isSection = ({ lines }: ConfigEdit): boolean => lines !== undefined;
  const ordered = [...edits.filter((edit) => !isSection(edit)), ...edits.filter(isSection)];
  try {
    const text = ordered.reduce((current, edit) => withEdit(current, edit, editConfig), before);
    return { text, keys: ordered.map(({ key }) => key.join('.')) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new UpdateStop(`${CONFIG_FILE}: ${reason}. Nothing was changed.`);
  }
}

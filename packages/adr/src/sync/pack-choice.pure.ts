import type { ChoiceRecord, ProjectConfig } from './sync.types.ts';

export const PROJECT_CONFIG = 'harness.config.json';

const ADR_PACKS_VALUE = /("adrPacks"\s*:\s*)\[[^\]]*\]/;
const EMPTY_OBJECT = /^\s*\{\s*\}\s*$/;
const CLOSING_BRACE = /\s*\}\s*$/;

const listOf = (packs: readonly string[]): string => `[${packs.map((pack) => JSON.stringify(pack)).join(', ')}]`;

function withPacks(text: string | undefined, packs: readonly string[]): string {
  const list = listOf(packs);
  if (text === undefined || EMPTY_OBJECT.test(text)) return `{\n  "adrPacks": ${list}\n}\n`;
  if (ADR_PACKS_VALUE.test(text)) return text.replace(ADR_PACKS_VALUE, (_, head: string) => `${head}${list}`);
  return text.replace(CLOSING_BRACE, (closing) => `,\n  "adrPacks": ${list}${closing}`);
}

export function choiceRecord(config: ProjectConfig, named: readonly string[]): ChoiceRecord | undefined {
  const recorded = config.packs ?? [];
  const unrecorded = [...new Set(named)].filter((id) => !recorded.includes(id));
  if (unrecorded.length === 0) return undefined;
  return { path: PROJECT_CONFIG, text: withPacks(config.text, [...recorded, ...unrecorded]), packs: unrecorded };
}

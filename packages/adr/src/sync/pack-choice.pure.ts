import type { ChoiceRecord, ProjectConfig } from './sync.types.ts';

export const PROJECT_CONFIG = 'harness.config.json';

const KEY_OR_BRACKET = /"adrPacks"\s*:\s*|"(?:\\.|[^"\\])*"|[{}[\]]/g;
const PACKS_KEY = /^"adrPacks"\s*:/;
const DEPTH_STEP: Readonly<Record<string, number>> = { '{': 1, '[': 1, '}': -1, ']': -1 };
const LIST = /\[(?:"(?:\\.|[^"\\])*"|[^"\]])*\]/y;
const EMPTY_OBJECT = /^\s*\{\s*\}\s*$/;
const CLOSING_BRACE = /\s*\}\s*$/;

const listOf = (packs: readonly string[]): string => `[${packs.map((pack) => JSON.stringify(pack)).join(', ')}]`;

function startOfPacks(text: string): number | undefined {
  let depth = 0;
  for (const { 0: token, index } of text.matchAll(KEY_OR_BRACKET)) {
    if (depth === 1 && PACKS_KEY.test(token)) return index + token.length;
    depth += DEPTH_STEP[token] ?? 0;
  }
  return undefined;
}

function endOfList(text: string, start: number): number {
  LIST.lastIndex = start;
  return start + (LIST.exec(text)?.[0].length ?? 0);
}

function withPacks(text: string | undefined, packs: readonly string[]): string {
  const list = listOf(packs);
  if (text === undefined || EMPTY_OBJECT.test(text)) return `{\n  "adrPacks": ${list}\n}\n`;
  const start = startOfPacks(text);
  if (start !== undefined) return `${text.slice(0, start)}${list}${text.slice(endOfList(text, start))}`;
  return text.replace(CLOSING_BRACE, (closing) => `,\n  "adrPacks": ${list}${closing}`);
}

export function choiceRecord(config: ProjectConfig, named: readonly string[]): ChoiceRecord | undefined {
  const recorded = config.packs ?? [];
  const unrecorded = [...new Set(named)].filter((id) => !recorded.includes(id));
  if (unrecorded.length === 0) return undefined;
  return { path: PROJECT_CONFIG, text: withPacks(config.text, [...recorded, ...unrecorded]), packs: unrecorded };
}

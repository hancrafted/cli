import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createConfig, editConfig, type EditedKey, type EditedValue, readUserConfig } from '@hancrafted/config';
import type { FsRead } from '@hancrafted/kernel';
import { parse } from 'yaml';
import { type Block, refuseStrayFolders } from '../../../../tooling/acceptance/cases.ts';
import { REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { ADR, MARKDOWN, SLOTS, USER_SLOTS } from './domain-sections.ts';

interface CaseFile {
  readonly title: string;
  readonly folder?: string;
  readonly named?: string;
  readonly set?: EditedKey;
  readonly to?: EditedValue;
}

export interface ConfigCase extends CaseFile {
  readonly input: string;
  readonly expected: unknown;
}

const CASES = join(REPOSITORY, 'packages/config/acceptance/cases');
const USER_FILE = 'hancrafted.config.yaml';
const KEYS = { 'read-config': ['folder', 'named'], 'read-user-config': [], 'edit-config': ['set', 'to'] };

export type Group = keyof typeof KEYS;

const textOf = (path: string): string | undefined => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);

function caseIn(folder: string, group: Group): ConfigCase {
  const file = parse(textOf(join(folder, 'case.yaml')) ?? '') as CaseFile;
  const edited = textOf(join(folder, 'output', USER_FILE));
  const answer = textOf(join(folder, 'expected.yaml'));
  const problems = [
    ...Object.keys(file).flatMap((key) => (['title', ...KEYS[group]].includes(key) ? [] : [`the unknown key ${key}`])),
    ...readdirSync(folder).flatMap((name) =>
      ['case.yaml', 'input', 'output', 'expected.yaml'].includes(name) ? [] : [`the file ${name}, which nothing reads`],
    ),
    ...(file.title === undefined ? ['no title'] : []),
    ...((edited === undefined) === (answer === undefined) ? ['not exactly one of output/ and expected.yaml'] : []),
  ];
  if (problems.length > 0) throw new Error(`${folder} has ${problems.join('; ')}`);
  return { ...file, input: join(folder, 'input'), expected: edited ?? parse(answer ?? '') };
}

export function configCases(group: Group, block: Block): ConfigCase[] {
  refuseStrayFolders(CASES);
  const root = join(CASES, group, block);
  return readdirSync(root).map((name) => {
    const configCase = caseIn(join(root, name), group);
    return { ...configCase, title: `${name}: ${configCase.title}` };
  });
}

function contentOf(path: string): FsRead {
  try {
    return { kind: 'text', text: readFileSync(path, 'utf8') };
  } catch (error) {
    const { code = 'unknown' } = error as NodeJS.ErrnoException;
    return code === 'ENOENT' ? { kind: 'missing' } : { kind: 'failed', code };
  }
}

export async function readingOf({ input, folder = '.', named }: ConfigCase): Promise<unknown> {
  const readAt = async (path: string) => contentOf(join(input, path));
  const reading = await createConfig([ADR, MARKDOWN, SLOTS]).read({ folder, named }, readAt);
  return reading.kind === 'refused' ? { refused: reading.lines } : { file: reading.file, value: reading.value };
}

export function userReadingOf({ input }: ConfigCase): unknown {
  const content = contentOf(join(input, USER_FILE));
  const { kind, value, lines } = readUserConfig({ path: USER_FILE, content }, USER_SLOTS);
  return { kind, value, ignored: lines };
}

export function editOf({ input, set, to }: ConfigCase): unknown {
  if (set === undefined || to === undefined) throw new Error(`${input} needs set and to`);
  try {
    return editConfig(textOf(join(input, USER_FILE)) ?? '', set, to);
  } catch (error) {
    return { refused: error instanceof Error ? error.message : String(error) };
  }
}

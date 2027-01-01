import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

import { adrLine, describeDrift, indexLine, skillLine, withBlock, type Block } from './agents-blocks.ts';
import { refuseSharedIds } from './agents-visions.ts';

const GUIDE = 'AGENTS.md';
const ADR_INDEX = '.archgate/index.md';
const GUIDE_LIMIT_BYTES = 24_000;
const SUBAGENT_HOOK_LIMIT_CHARACTERS = 10_000;
const INDEXES = ['packages/*/docs/index.md', 'docs/index.md', ADR_INDEX];
const ADRS = '.archgate/adrs/*.md';
const PRINCIPLES = 'skills/principles/*/SKILL.md';
const PLAYBOOKS = 'skills/playbook/*/SKILL.md';
const VISIONS = 'docs/vision/*.md';
const HOOKS = ['.claude/settings.json', '.github/hooks/subagent-context.json'];
const HOOK_CALL = /subagent-context\.ts (?:claude|copilot)((?: [\w-]+)+)/g;
const GLOSSARY_MAP = 'GLOSSARY-MAP.md';
const GLOSSARIES = ['GLOSSARY.md', 'packages/*/GLOSSARY.md'];
const SKILL_GLOSSARIES = 'skills/**/GLOSSARY.md';
const PRINCIPLES_PAGE = 'docs/vision/principles.md';

type LineOf = (path: string, text: string) => string;

function lineFrom(path: string, lineOf: LineOf): string {
  try {
    return lineOf(path, readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${path} ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

const linesFrom = (globs: readonly string[], lineOf: LineOf) => (): string[] =>
  globs.flatMap((glob) => globSync(glob).sort()).map((path) => lineFrom(path, lineOf));

function assertReachesSubagents(path: string, text: string): void {
  if (text.length > SUBAGENT_HOOK_LIMIT_CHARACTERS)
    throw new Error(
      `${path} has ${text.length} characters, and Claude Code gives a subagent only a preview above ${SUBAGENT_HOOK_LIMIT_CHARACTERS}`,
    );
}

function assertHooksDeliver(paths: readonly string[]): void {
  const deep = globSync('docs/vision/*/**/*.md');
  if (deep.length > 0) throw new Error(`docs/vision/ has no subfolders, and no list would hold ${deep.join(', ')}`);
  const names = paths.map((path) => basename(path, '.md')).toSorted();
  for (const file of HOOKS) {
    const calls = [...readFileSync(file, 'utf8').matchAll(HOOK_CALL)];
    const delivered = calls.flatMap(([, list = '']) => list.trim().split(' ')).toSorted();
    if (delivered.join() !== names.join())
      throw new Error(`${file} gives a subagent ${delivered.join(', ')}, and docs/vision/ holds ${names.join(', ')}`);
  }
}

function visionLines(): string[] {
  const visions = globSync(VISIONS).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
  refuseSharedIds(visions);
  assertHooksDeliver(visions.map(({ path }) => path));
  for (const { path, text } of visions) assertReachesSubagents(path, text);
  return linesFrom([VISIONS], indexLine)();
}

const TARGETS: Readonly<Record<string, Readonly<Record<string, () => string[]>>>> = {
  [ADR_INDEX]: { adrs: linesFrom([ADRS], adrLine) },
  [PRINCIPLES_PAGE]: { principles: linesFrom([PRINCIPLES], skillLine) },
  [GLOSSARY_MAP]: {
    glossaries: linesFrom(GLOSSARIES, indexLine),
    'skill-glossaries': linesFrom([SKILL_GLOSSARIES], indexLine),
  },
  [GUIDE]: {
    visions: visionLines,
    domains: linesFrom(INDEXES, indexLine),
    playbooks: linesFrom([PLAYBOOKS], skillLine),
  },
};

interface Target {
  readonly file: string;
  readonly current: string;
  readonly expected: string;
  readonly blocks: readonly Block[];
}

function assertFits(text: string): void {
  const sizeBytes = Buffer.byteLength(text);
  if (sizeBytes >= GUIDE_LIMIT_BYTES)
    throw new Error(`has ${sizeBytes} bytes, and Antigravity cuts it off at ${GUIDE_LIMIT_BYTES}`);
}

function targetOf(file: string): Target {
  try {
    const blocks = Object.entries(TARGETS[file] ?? {}).map(([name, linesOf]): Block => ({ name, lines: linesOf() }));
    const current = readFileSync(file, 'utf8');
    const expected = blocks.reduce(withBlock, current);
    if (file === GUIDE) assertFits(expected);
    if (file === PRINCIPLES_PAGE) assertReachesSubagents(file, expected);
    return { file, current, expected, blocks };
  } catch (error) {
    throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

function check({ file, current, expected, blocks }: Target): number {
  if (current === expected) return 0;
  const drift = blocks.flatMap((block) => describeDrift(current, block).map((line) => `${block.name} ${line}`));
  for (const line of drift.length > 0 ? drift : ['a generated block differs in blank lines or order'])
    console.error(`${file}: ${line}`);
  console.error(`${file} is out of date: run npm run gen:agents`);
  return 1;
}

function generate({ file, expected, blocks }: Target): number {
  writeFileSync(file, expected);
  for (const { name, lines } of blocks) console.log(`${file}: ${lines.length} line(s) in ${name}`);
  return 0;
}

function main(): number {
  try {
    const targets = Object.keys(TARGETS).map(targetOf);
    return Math.max(...targets.map(process.argv.includes('--check') ? check : generate));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

process.exitCode = main();

import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { describeDrift, indexLine, skillLine, SUBAGENT_PARTS, textIn, withBlock, type Block } from './agents-blocks.ts';
import { visionLines, type Vision } from './agents-visions.ts';

const TARGET_FILE = 'AGENTS.md';
const TARGET_LIMIT_BYTES = 24_000;
const SUBAGENT_PART_LIMIT_CHARACTERS = 10_000;
const DOMAIN_INDEXES = 'packages/*/docs/index.md';
const PRINCIPLES = 'skills/principles/*/SKILL.md';
const PLAYBOOKS = 'skills/playbook/*/SKILL.md';
const VISIONS = [
  'docs/vision/product.md',
  'docs/vision/software-architecture.md',
  'docs/vision/information-architecture.md',
];

type LineOf = (path: string, text: string) => string;

function lineFrom(path: string, lineOf: LineOf): string {
  try {
    return lineOf(path, readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${path} ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

const linesFrom = (glob: string, lineOf: LineOf) => (): string[] =>
  globSync(glob)
    .sort()
    .map((path) => lineFrom(path, lineOf));

const readVision = (path: string): Vision => ({ path, text: readFileSync(path, 'utf8') });

const BLOCKS: Readonly<Record<string, () => string[]>> = {
  visions: () => visionLines(VISIONS.map(readVision)),
  domains: linesFrom(DOMAIN_INDEXES, indexLine),
  principles: linesFrom(PRINCIPLES, skillLine),
  playbooks: linesFrom(PLAYBOOKS, skillLine),
};

function assertReachesSubagents(text: string, part: string): void {
  const sizeCharacters = textIn(text, part).length;
  if (sizeCharacters > SUBAGENT_PART_LIMIT_CHARACTERS)
    throw new Error(
      `has ${sizeCharacters} characters in ${part}, and Claude Code gives a subagent only a preview above ${SUBAGENT_PART_LIMIT_CHARACTERS}`,
    );
}

function assertFits(text: string): void {
  const sizeBytes = Buffer.byteLength(text);
  if (sizeBytes >= TARGET_LIMIT_BYTES)
    throw new Error(`has ${sizeBytes} bytes, and Antigravity cuts it off at ${TARGET_LIMIT_BYTES}`);
  for (const part of SUBAGENT_PARTS) assertReachesSubagents(text, part);
}

function check(current: string, expected: string, blocks: readonly Block[]): number {
  if (current === expected) return 0;
  const drift = blocks.flatMap((block) => describeDrift(current, block).map((line) => `${block.name} ${line}`));
  for (const line of drift.length > 0 ? drift : ['a generated block differs in blank lines or order'])
    console.error(`${TARGET_FILE}: ${line}`);
  console.error(`${TARGET_FILE} is out of date: run npm run gen:agents`);
  return 1;
}

function generate(expected: string, blocks: readonly Block[]): number {
  writeFileSync(TARGET_FILE, expected);
  for (const { name, lines } of blocks) console.log(`${TARGET_FILE}: ${lines.length} line(s) in ${name}`);
  return 0;
}

function main(): number {
  try {
    const blocks = Object.entries(BLOCKS).map(([name, linesOf]): Block => ({ name, lines: linesOf() }));
    const current = readFileSync(TARGET_FILE, 'utf8');
    const expected = blocks.reduce(withBlock, current);
    assertFits(expected);
    return process.argv.includes('--check') ? check(current, expected, blocks) : generate(expected, blocks);
  } catch (error) {
    console.error(`${TARGET_FILE}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

process.exitCode = main();

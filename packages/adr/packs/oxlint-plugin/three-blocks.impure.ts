import { matchesAny } from './path-patterns.pure.ts';
import type { CodeRule, Finding, SourceFile } from './plugin.types.ts';
import { readRepositoryFile } from './repository.impure.ts';
import { TEST_FILE } from './test-file.pure.ts';

const PROVENANCE = '(HTEST-002 [suite-three-blocks])';
const BLOCKS = ['success cases', 'failure cases', 'edge cases'];
const TOP_LEVEL_BLOCK = /^describe(?:\.\w+)*\(\s*(['"`])(.*?)\1/;
const LANE = /^(.*?)(\.(?:slow|build|acceptance|live))?\.test\.([cm]?[jt]sx?)$/;

// decision: HTEST-002 §1.2
const SIBLING_LANES: Readonly<Record<string, readonly string[]>> = {
  '': ['.slow'],
  '.slow': [''],
  '.build': [''],
  '.acceptance': [],
  '.live': ['', '.slow', '.build'],
};

interface Block {
  readonly line: number;
  readonly name: string;
}

const blocksIn = (text: string): readonly Block[] =>
  text.split('\n').flatMap((line, index) => {
    const name = TOP_LEVEL_BLOCK.exec(line)?.[2];
    return name === undefined ? [] : [{ line: index + 1, name }];
  });

function siblingsOf(path: string): readonly string[] {
  const [, stem, lane = '', extension] = LANE.exec(path) ?? [];
  return stem === undefined ? [] : SIBLING_LANES[lane].map((other) => `${stem}${other}.test.${extension}`);
}

function wrongBlocks(blocks: readonly Block[]): readonly Finding[] {
  return blocks.flatMap(({ line, name }, index) => {
    const repeated = blocks.slice(0, index).some((earlier) => earlier.name === name);
    if (BLOCKS.includes(name) && !repeated) return [];
    const problem = repeated ? 'a repeat' : 'not one of success cases, failure cases, edge cases';
    return [
      {
        line,
        message: `Top-level describe '${name}' is ${problem} — fold it into the block it belongs to ${PROVENANCE}.`,
      },
    ];
  });
}

function missingBlocks({ root, path, settings }: SourceFile, own: readonly Block[]): readonly string[] {
  const siblings = siblingsOf(path)
    .filter((sibling) => !matchesAny(sibling, settings.testDataFiles))
    .flatMap((sibling) => blocksIn(readRepositoryFile(root, sibling) ?? ''));
  const held = new Set([...own, ...siblings].map(({ name }) => name));
  return BLOCKS.filter((name) => !held.has(name));
}

export const threeBlocks: CodeRule = {
  covers: ({ path }) => TEST_FILE.test(path),
  check(file) {
    const own = blocksIn(file.text);
    const missing = missingBlocks(file, own);
    if (missing.length === 0) return wrongBlocks(own);
    const message = `Test file has no top-level describe '${missing.join("', '")}' — every suite splits into success cases, failure cases and edge cases ${PROVENANCE}.`;
    return [...wrongBlocks(own), { line: 1, message }];
  },
};

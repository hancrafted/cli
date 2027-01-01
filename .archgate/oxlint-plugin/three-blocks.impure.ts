import { isGoverned } from './governed-files.pure.ts';
import type { CodeRule, Finding, SourceFile, SyntaxNode } from './plugin.types.ts';
import { readRepositoryFile } from './repository.impure.ts';
import { nodeIn, nodesIn, rootName } from './syntax.pure.ts';
import { TEST_FILE } from './test-file.pure.ts';

const PROVENANCE = '(HTEST-002 [suite-three-blocks])';
const BLOCKS = ['success cases', 'failure cases', 'edge cases'];
const BLOCK_LINE = /^([ \t]*)describe(?:\.\w+)*\(\s*(['"`])(.*?)\2/gm;
const LANE = /^(.*?)(\.(?:slow|build|acceptance|live))?\.test\.([cm]?[jt]sx?)$/;
const TITLES = new Set<string | undefined>(['Literal', 'TemplateLiteral']);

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

function blockOf(statement: SyntaxNode, text: string): readonly Block[] {
  const call = nodeIn(statement, 'expression');
  const [title] = call?.type === 'CallExpression' ? nodesIn(call, 'arguments') : [];
  if (!TITLES.has(title?.type) || rootName(nodeIn(call, 'callee')) !== 'describe') return [];
  return [{ line: statement.loc.start.line, name: text.slice(title.range[0] + 1, title.range[1] - 1) }];
}

function blockNamesIn(text: string): readonly string[] {
  const blocks = [...text.matchAll(BLOCK_LINE)].map(([, indent, , name]) => ({ depth: indent.length, name }));
  const top = Math.min(...blocks.map(({ depth }) => depth));
  return blocks.filter(({ depth }) => depth === top).map(({ name }) => name);
}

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
    .filter((sibling) => isGoverned(sibling, settings))
    .flatMap((sibling) => blockNamesIn(readRepositoryFile(root, sibling) ?? ''));
  const held = new Set([...own.map(({ name }) => name), ...siblings]);
  return BLOCKS.filter((name) => !held.has(name));
}

export const threeBlocks: CodeRule = {
  covers: ({ path }) => TEST_FILE.test(path),
  check(file, program) {
    const own = program.body.flatMap((statement) => blockOf(statement, file.text));
    const missing = missingBlocks(file, own);
    if (missing.length === 0) return wrongBlocks(own);
    const message = `Test file has no top-level describe '${missing.join("', '")}' — every suite splits into success cases, failure cases and edge cases ${PROVENANCE}.`;
    return [...wrongBlocks(own), { line: 1, message }];
  },
};

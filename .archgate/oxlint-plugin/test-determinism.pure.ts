import { bannedTextIn } from './banned-text.pure.ts';
import type { BannedText, CodeRule, Finding, ProgramNode, SyntaxNode } from './plugin.types.ts';
import { everyNode, identifierName, nodeIn } from './syntax.pure.ts';

const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const ACCEPTANCE_TEST = /\.acceptance\.(?:slow\.)?test\.[cm]?[jt]sx?$/;
const PROVENANCE = '(HTEST-001 [test-determinism])';

// decision: HTEST-001 §1.1
// decision: HTEST-001 §2.2
const BANNED: readonly BannedText[] = [
  {
    pattern: /\bvi\.(?:mock|doMock|unmock|spyOn|mocked|stubGlobal|stubEnv|useFakeTimers)\b/,
    what: 'a mock, spy or stub',
  },
  { pattern: /\bjest\.\w+/, what: 'a jest mock helper' },
  { pattern: /\.\w*Snapshot\s*\(/, what: 'a snapshot matcher' },
  { pattern: /\b(?:it|test|describe|suite)(?:\.\w+)*\.(?:skip|only|todo)\b/, what: 'a skipped, focused or todo test' },
  { pattern: /\b(?:xit|xdescribe|fit|fdescribe)\s*\(/, what: 'a skipped or focused test' },
  { pattern: /\bDate\.now\s*\(|\bnew Date\s*\(\s*\)/, what: 'an ambient clock read' },
  { pattern: /\bperformance\.now\s*\(/, what: 'an ambient clock read' },
  { pattern: /\bMath\.random\s*\(/, what: 'ambient randomness' },
];

function rootName(node: SyntaxNode | undefined): string | undefined {
  let current = node;
  while (current?.type === 'MemberExpression') current = nodeIn(current, 'object');
  return identifierName(current);
}

const isExpectedFailure = (node: SyntaxNode): boolean =>
  node.type === 'MemberExpression' &&
  identifierName(nodeIn(node, 'property')) === 'fails' &&
  ['it', 'test'].includes(rootName(node) ?? '');

const expectedFailures = (program: ProgramNode): readonly Finding[] =>
  [...everyNode(program)].filter(isExpectedFailure).map((node) => ({
    line: node.loc.start.line,
    message: `A test that is expected to fail may stand only in an Acceptance test that states wanted behaviour — fix the code or delete the test ${PROVENANCE}.`,
  }));

export const testDeterminism: CodeRule = {
  covers: ({ path }) => TEST_FILE.test(path),
  check({ path, text }, program) {
    const advice = `pass the value in, or write a hand-made stand-in in the test file ${PROVENANCE}`;
    const hasNothingToFind = ACCEPTANCE_TEST.test(path) || !text.includes('.fails');
    const gaps = hasNothingToFind ? [] : expectedFailures(program);
    return [...bannedTextIn(text, BANNED, advice), ...gaps];
  },
};

import type { CodeRule, Finding, SourceFile, SyntaxNode } from './plugin.types.ts';
import { everyNode, identifierName, nodeIn } from './syntax.pure.ts';

const FULL_WORDS: Readonly<Record<string, string>> = {
  ms: 'Milliseconds',
  sec: 'Seconds',
  secs: 'Seconds',
  min: 'Minutes or Minimum',
  mins: 'Minutes',
  px: 'Pixels',
  pct: 'Percent',
  deg: 'Degrees',
  hz: 'Hertz',
  fps: 'FramesPerSecond',
};
const UNITS = Object.keys(FULL_WORDS);
const capitalised = UNITS.map((unit) => `${unit[0].toUpperCase()}${unit.slice(1)}`).join('|');
const upperCase = UNITS.join('|').toUpperCase();

// decision: HCODE-005 §2.2
const ABBREVIATED_SUFFIXES = [
  new RegExp(`[A-Za-z0-9](${capitalised})$`),
  new RegExp(`[a-z0-9](${upperCase})$`),
  new RegExp(`[_0-9](${UNITS.join('|')})$`, 'i'),
];

const DECLARATIONS = new Set([
  'VariableDeclarator',
  'FunctionDeclaration',
  'FunctionExpression',
  'TSDeclareFunction',
  'ClassDeclaration',
  'ClassExpression',
  'TSInterfaceDeclaration',
  'TSTypeAliasDeclaration',
  'TSEnumDeclaration',
]);
const MEMBERS = new Set([
  'TSPropertySignature',
  'PropertyDefinition',
  'TSAbstractPropertyDefinition',
  'AccessorProperty',
  'TSAbstractAccessorProperty',
]);
const NUMERIC_TYPE = /^(?:number|bigint)\b/;

function abbreviatedUnit(name: string): string | undefined {
  for (const suffix of ABBREVIATED_SUFFIXES) {
    const unit = suffix.exec(name)?.[1];
    if (unit !== undefined) return unit;
  }
  return undefined;
}

const textOf = (file: SourceFile, node: SyntaxNode | undefined): string =>
  node === undefined ? '' : file.text.slice(...node.range);

const WORD = /[\w$]+/g;

const holdsAbbreviatedUnit = (text: string): boolean =>
  (text.match(WORD) ?? []).some((word) => abbreviatedUnit(word) !== undefined);

function numericName(file: SourceFile, node: SyntaxNode): SyntaxNode | undefined {
  if (node.type === 'TSNamedTupleMember') {
    return NUMERIC_TYPE.test(textOf(file, nodeIn(node, 'elementType'))) ? nodeIn(node, 'label') : undefined;
  }
  const type = nodeIn(nodeIn(node, 'typeAnnotation'), 'typeAnnotation');
  if (!NUMERIC_TYPE.test(textOf(file, type))) return undefined;
  if (node.type === 'RestElement') return nodeIn(node, 'argument');
  return MEMBERS.has(node.type) ? nodeIn(node, 'key') : node;
}

const declaredName = (file: SourceFile, node: SyntaxNode): SyntaxNode | undefined =>
  DECLARATIONS.has(node.type) ? nodeIn(node, 'id') : numericName(file, node);

const spelledName = (node: SyntaxNode): string =>
  node.type === 'PrivateIdentifier' ? String(node.name) : (identifierName(node) ?? '');

function findingFor(node: SyntaxNode): Finding | undefined {
  const name = spelledName(node);
  const unit = abbreviatedUnit(name);
  if (unit === undefined) return undefined;
  const fullWord = FULL_WORDS[unit.toLowerCase()];
  return {
    line: node.loc.start.line,
    message: `'${name}' abbreviates its unit '${unit}' — spell it in full (${fullWord}) (HCODE-005 [unit-suffix-in-full]).`,
  };
}

export const unitSuffixInFull: CodeRule = {
  covers: () => true,
  check(file, program) {
    if (!holdsAbbreviatedUnit(file.text)) return [];
    const names = new Set<SyntaxNode>();
    for (const node of everyNode(program)) {
      const name = declaredName(file, node);
      if (name !== undefined) names.add(name);
    }
    return [...names].flatMap((name) => findingFor(name) ?? []);
  },
};

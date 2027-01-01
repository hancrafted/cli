import { placesBesidePackages, placesInPackages } from './package-folders.pure.ts';
import type { CodeRule, ProgramNode, SyntaxNode } from './plugin.types.ts';
import { identifierName, nodeIn, nodesIn } from './syntax.pure.ts';

const TYPES_FILE = /\.types\.[cm]?tsx?$/;
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;
const TYPE_DECLARATIONS = new Set(['TSInterfaceDeclaration', 'TSTypeAliasDeclaration', 'TSEnumDeclaration']);
const VALUE_DECLARATIONS = new Set([
  'VariableDeclaration',
  'FunctionDeclaration',
  'TSDeclareFunction',
  'ClassDeclaration',
  'TSImportEqualsDeclaration',
]);
const RUNTIME_IMPORTS = new Set(['ImportDeclaration', 'TSImportEqualsDeclaration']);
const EXPORTS = new Set(['ExportNamedDeclaration', 'ExportDefaultDeclaration', 'ExportAllDeclaration']);
const TYPES_MODULE = /\.types(?:\.[cm]?[jt]sx?)?$/;

// decision: HMOD-003 §1.1
const EXPORTED_TYPE = 'An exported type declaration lives in a .types file — move it there and re-export it';
// decision: HMOD-003 §2
const RUNTIME_EXPORT = 'A .types file exports no runtime value — move the value to a .pure or .impure file';
const RUNTIME_IMPORT = 'A .types file takes only type-only imports — write import type';

const isType = (node: SyntaxNode | undefined): boolean => node !== undefined && TYPE_DECLARATIONS.has(node.type);

const importedTypes = (program: ProgramNode): readonly (string | undefined)[] =>
  program.body
    .filter(({ type }) => type === 'ImportDeclaration')
    .flatMap((node) =>
      nodesIn(node, 'specifiers')
        .filter(({ importKind }) => node.importKind === 'type' || importKind === 'type')
        .map((specifier) => identifierName(nodeIn(specifier, 'local'))),
    );

const localTypes = (program: ProgramNode): ReadonlySet<string | undefined> =>
  new Set(
    program.body
      .map((node) => nodeIn(node, 'declaration') ?? node)
      .filter(isType)
      .map((node) => identifierName(nodeIn(node, 'id'))),
  );

const listedNames = (node: SyntaxNode): readonly (string | undefined)[] =>
  nodeIn(node, 'source') === undefined
    ? nodesIn(node, 'specifiers').map((specifier) => identifierName(nodeIn(specifier, 'local')))
    : [];

function exportsType(node: SyntaxNode, types: ReadonlySet<string | undefined>): boolean {
  const declaration = nodeIn(node, 'declaration');
  const names = [...listedNames(node), identifierName(declaration)].filter((name) => name !== undefined);
  return isType(declaration) || names.some((name) => types.has(name));
}

function exportsOnlyTypes(node: SyntaxNode): boolean {
  const specifiers = nodesIn(node, 'specifiers');
  return (
    node.exportKind === 'type' || (specifiers.length > 0 && specifiers.every((each) => each.exportKind === 'type'))
  );
}

function exportsValue(node: SyntaxNode, types: ReadonlySet<string | undefined>): boolean {
  if (!EXPORTS.has(node.type)) return false;
  const declaration = nodeIn(node, 'declaration');
  const source = nodeIn(node, 'source');
  if (node.type === 'ExportDefaultDeclaration') return !exportsType(node, types);
  if (declaration !== undefined) return VALUE_DECLARATIONS.has(declaration.type);
  if (exportsOnlyTypes(node)) return false;
  if (source !== undefined) return !TYPES_MODULE.test(String(source.value));
  return listedNames(node).some((name) => !types.has(name));
}

const problemIn =
  (inTypesFile: boolean, types: ReadonlySet<string | undefined>) =>
  (node: SyntaxNode): string | undefined => {
    if (!inTypesFile) return EXPORTS.has(node.type) && exportsType(node, types) ? EXPORTED_TYPE : undefined;
    if (exportsValue(node, types)) return RUNTIME_EXPORT;
    return RUNTIME_IMPORTS.has(node.type) && node.importKind !== 'type' ? RUNTIME_IMPORT : undefined;
  };

export const typesPlacement: CodeRule = {
  covers: ({ path, settings: { packageFolders } }) =>
    !TEST_FILE.test(path) &&
    [...placesInPackages(path, packageFolders), ...placesBesidePackages(path, packageFolders)].length > 0,
  check({ path }, program) {
    const inTypesFile = TYPES_FILE.test(path);
    const own = localTypes(program);
    const problem = problemIn(inTypesFile, inTypesFile ? new Set([...own, ...importedTypes(program)]) : own);
    return program.body.flatMap((node) => {
      const text = problem(node);
      return text === undefined
        ? []
        : [{ line: node.loc.start.line, message: `${text} (HMOD-003 [hmod-types-placement]).` }];
    });
  },
};

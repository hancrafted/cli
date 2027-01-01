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
]);

// decision: HMOD-003 §1.1
const EXPORTED_TYPE = 'An exported type declaration lives in a .types file — move it there and re-export it';
// decision: HMOD-003 §2
const RUNTIME_EXPORT = 'A .types file exports no runtime value — move the value to a .pure or .impure file';
const RUNTIME_IMPORT = 'A .types file takes only type-only imports — write import type';

const isType = (node: SyntaxNode | undefined): boolean => node !== undefined && TYPE_DECLARATIONS.has(node.type);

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

function exportsValue(node: SyntaxNode, types: ReadonlySet<string | undefined>): boolean {
  const declaration = nodeIn(node, 'declaration');
  if (node.type === 'ExportDefaultDeclaration') return !exportsType(node, types);
  if (node.type !== 'ExportNamedDeclaration') return false;
  if (declaration !== undefined) return VALUE_DECLARATIONS.has(declaration.type);
  return node.exportKind !== 'type' && listedNames(node).some((name) => !types.has(name));
}

const isExport = (node: SyntaxNode): boolean =>
  node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration';

const problemIn =
  (inTypesFile: boolean, types: ReadonlySet<string | undefined>) =>
  (node: SyntaxNode): string | undefined => {
    if (!inTypesFile) return isExport(node) && exportsType(node, types) ? EXPORTED_TYPE : undefined;
    if (exportsValue(node, types)) return RUNTIME_EXPORT;
    return node.type === 'ImportDeclaration' && node.importKind !== 'type' ? RUNTIME_IMPORT : undefined;
  };

export const typesPlacement: CodeRule = {
  covers: ({ path, settings: { packageFolders } }) =>
    !TEST_FILE.test(path) &&
    [...placesInPackages(path, packageFolders), ...placesBesidePackages(path, packageFolders)].length > 0,
  check({ path }, program) {
    const problem = problemIn(TYPES_FILE.test(path), localTypes(program));
    return program.body.flatMap((node) => {
      const text = problem(node);
      return text === undefined
        ? []
        : [{ line: node.loc.start.line, message: `${text} (HMOD-003 [hmod-types-placement]).` }];
    });
  },
};

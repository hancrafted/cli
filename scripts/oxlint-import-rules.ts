import { dirname, join, normalize, sep } from 'node:path';

const PATH_MODULE = /^(?:node:)?path(?:\/(?:posix|win32))?$/;
const PLATFORM_MEMBERS = new Set(['posix', 'win32']);
const RESOLVE = 'resolve';
const PATH_MESSAGE = 'path.resolve reads the process cwd; resolve against a root only in packages/host';
const SKILL_FOLDER = /(?:^|[\\/])packages[\\/]eval[\\/]skills[\\/]([^\\/]+)[\\/]/;
const SKILL_MESSAGE =
  'A skill script imports only its own skill; move what two skills share out of packages/eval/skills';

interface Node {
  type: string;
  name?: string;
  value?: unknown;
  computed?: boolean;
  object?: Node;
  property?: Node;
  key?: Node;
  init?: Node | null;
  id?: Node;
  properties?: Node[];
  source?: Node | null;
  local?: Node;
  imported?: Node;
  specifiers?: Node[];
}

interface Context {
  filename: string;
  report(report: { node: Node; message: string }): void;
}

const memberName = (node: Node | undefined): unknown => (node?.computed ? node.property?.value : node?.property?.name);

const isPathBinding = (bindings: Set<string>, node: Node | undefined): boolean => {
  if (node?.type === 'Identifier') return bindings.has(node.name ?? '');
  return (
    node?.type === 'MemberExpression' &&
    isPathBinding(bindings, node.object) &&
    PLATFORM_MEMBERS.has(String(memberName(node)))
  );
};

const destructuresResolve = (pattern: Node | undefined): boolean =>
  pattern?.type === 'ObjectPattern' && (pattern.properties ?? []).some((property) => property.key?.name === RESOLVE);

const bindsPathModule = (specifier: Node): boolean =>
  specifier.type !== 'ImportSpecifier' || PLATFORM_MEMBERS.has(specifier.imported?.name ?? '');

const noPathResolve = {
  create(context: Context) {
    const bindings = new Set<string>();
    return {
      ImportDeclaration(node: Node) {
        if (!PATH_MODULE.test(String(node.source?.value))) return;
        const names = (node.specifiers ?? []).filter(bindsPathModule).map((specifier) => specifier.local?.name ?? '');
        for (const name of names) bindings.add(name);
      },
      MemberExpression(node: Node) {
        if (memberName(node) === RESOLVE && isPathBinding(bindings, node.object))
          context.report({ node, message: PATH_MESSAGE });
      },
      VariableDeclarator(node: Node) {
        if (destructuresResolve(node.id) && isPathBinding(bindings, node.init ?? undefined)) {
          context.report({ node, message: PATH_MESSAGE });
        }
      },
    };
  },
};

function skillOf(file: string): string | undefined {
  return SKILL_FOLDER.exec(file)?.[1];
}

const noCrossSkillImport = {
  create(context: Context) {
    const own = skillOf(context.filename);
    const check = (node: Node, source: Node | null | undefined): void => {
      const specifier = source?.value;
      if (own === undefined || typeof specifier !== 'string' || !specifier.startsWith('.')) return;
      const target = skillOf(normalize(join(dirname(context.filename), specifier)) + sep);
      if (target !== undefined && target !== own) context.report({ node, message: SKILL_MESSAGE });
    };
    return {
      ImportDeclaration: (node: Node) => check(node, node.source),
      ExportNamedDeclaration: (node: Node) => check(node, node.source),
      ExportAllDeclaration: (node: Node) => check(node, node.source),
      ImportExpression: (node: Node) => check(node, node.source),
    };
  },
};

export default {
  meta: { name: 'hancrafted-imports' },
  rules: { 'no-path-resolve': noPathResolve, 'no-cross-skill-import': noCrossSkillImport },
};

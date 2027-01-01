import { dirname, join, normalize, sep } from 'node:path';

const PATH_MODULE = /^(?:node:)?path(?:\/(?:posix|win32))?$/;
const PLATFORM_MEMBERS = new Set(['posix', 'win32']);
const RESOLVE = 'resolve';
const PATH_MESSAGE = 'path.resolve reads the process cwd; resolve against a root only in packages/host';
const SKILL_FOLDER = /(?:^|[\\/])packages[\\/]evals[\\/]evals[\\/]harness[\\/]testing[\\/]skills[\\/]([^\\/]+)[\\/]/;
const SKILL_MESSAGE =
  'A skill script imports only its own skill; move what two skills share out of packages/evals/evals/harness/testing/skills';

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
  argument?: Node;
  callee?: Node;
  arguments?: Node[];
  expressions?: Node[];
  quasis?: { value: { cooked?: string } }[];
}

interface Context {
  filename: string;
  report(report: { node: Node; message: string }): void;
}

const memberName = (node: Node | undefined): unknown => (node?.computed ? node.property?.value : node?.property?.name);

const templateText = (template: Node): string | undefined =>
  template.expressions?.length === 0 ? template.quasis?.[0]?.value.cooked : undefined;

const literalText = (node: Node | null | undefined): unknown =>
  node?.type === 'TemplateLiteral' ? templateText(node) : node?.value;

const importsPathModule = (node: Node | undefined): boolean =>
  node?.type === 'AwaitExpression' &&
  node.argument?.type === 'ImportExpression' &&
  PATH_MODULE.test(String(literalText(node.argument.source)));

const isPathBinding = (bindings: Set<string>, node: Node | undefined): boolean => {
  if (node?.type === 'Identifier') return bindings.has(node.name ?? '');
  return importsPathModule(node) || isPlatformMember(bindings, node);
};

function isPlatformMember(bindings: Set<string>, node: Node | undefined): boolean {
  return (
    node?.type === 'MemberExpression' &&
    isPathBinding(bindings, node.object) &&
    PLATFORM_MEMBERS.has(String(memberName(node)))
  );
}

const isReflectGet = (node: Node): boolean =>
  node.callee?.type === 'MemberExpression' &&
  node.callee.object?.name === 'Reflect' &&
  memberName(node.callee) === 'get';

const destructuresResolve = (pattern: Node | undefined): boolean =>
  pattern?.type === 'ObjectPattern' && (pattern.properties ?? []).some((property) => property.key?.name === RESOLVE);

const localName = (specifier: Node): string => specifier.local?.name ?? '';

const importsResolve = (specifier: Node): boolean => specifier.imported?.name === RESOLVE;

const bindsPathModule = (specifier: Node): boolean =>
  specifier.type !== 'ImportSpecifier' || PLATFORM_MEMBERS.has(specifier.imported?.name ?? '');

const noPathResolve = {
  create(context: Context) {
    const bindings = new Set<string>();
    return {
      ImportDeclaration({ source, specifiers = [] }: Node) {
        if (!PATH_MODULE.test(String(source?.value))) return;
        for (const specifier of specifiers.filter(bindsPathModule)) bindings.add(localName(specifier));
        for (const named of specifiers.filter(importsResolve)) context.report({ node: named, message: PATH_MESSAGE });
      },
      CallExpression(node: Node) {
        const [target, key] = node.arguments ?? [];
        if (isReflectGet(node) && literalText(key) === RESOLVE && isPathBinding(bindings, target))
          context.report({ node, message: PATH_MESSAGE });
      },
      MemberExpression(node: Node) {
        if (memberName(node) === RESOLVE && isPathBinding(bindings, node.object))
          context.report({ node, message: PATH_MESSAGE });
      },
      VariableDeclarator(node: Node) {
        if (!isPathBinding(bindings, node.init ?? undefined)) return;
        if (node.id?.type === 'Identifier') bindings.add(node.id.name ?? '');
        if (destructuresResolve(node.id)) context.report({ node, message: PATH_MESSAGE });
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
      const specifier = literalText(source);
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

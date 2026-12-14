const GLOBAL_OBJECT = 'globalThis';
const MESSAGES: Readonly<Record<string, string>> = {
  process: 'Reach the process through a kernel port',
  console: 'Write through Io',
};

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
  callee?: Node;
  arguments?: Node[];
}

interface Context {
  report(report: { node: Node; message: string }): void;
}

const memberName = (node: Node | undefined): unknown => (node?.computed ? node.property?.value : node?.property?.name);

const messageFor = (name: unknown): string | undefined =>
  typeof name === 'string' && Object.hasOwn(MESSAGES, name) ? MESSAGES[name] : undefined;

const isReflectGet = (node: Node): boolean =>
  node.callee?.type === 'MemberExpression' &&
  node.callee.object?.name === 'Reflect' &&
  memberName(node.callee) === 'get';

const rule = {
  create(context: Context) {
    const aliases = new Set<string>();
    const isAlias = (node: Node | undefined): boolean => node?.type === 'Identifier' && aliases.has(node.name ?? '');
    const isGlobalObject = (node: Node | undefined): boolean =>
      isAlias(node) || (node?.type === 'Identifier' && node.name === GLOBAL_OBJECT);
    const report = (node: Node, name: unknown): void => {
      const message = messageFor(name);
      if (message !== undefined) context.report({ node, message });
    };
    const reportProperties = (pattern: Node | undefined): void => {
      for (const property of pattern?.properties ?? []) report(property, property.key?.name);
    };
    return {
      VariableDeclarator({ id, init }: Node) {
        const source = init ?? undefined;
        if (!isGlobalObject(source)) return;
        if (id?.type === 'Identifier') aliases.add(id.name ?? '');
        if (isAlias(source)) reportProperties(id);
      },
      MemberExpression(node: Node) {
        if (isAlias(node.object)) report(node, memberName(node));
      },
      CallExpression(node: Node) {
        const [target, key] = node.arguments ?? [];
        if (isReflectGet(node) && isGlobalObject(target)) report(node, key?.value);
      },
    };
  },
};

export default { meta: { name: 'hancrafted-globals' }, rules: { 'no-global-alias': rule } };

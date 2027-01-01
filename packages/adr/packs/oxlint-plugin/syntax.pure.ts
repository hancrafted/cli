import type { SyntaxNode } from './plugin.types.ts';

const isSyntaxNode = (value: unknown): value is SyntaxNode =>
  typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string';

export const nodeIn = (node: SyntaxNode | undefined, key: string): SyntaxNode | undefined => {
  const value = node?.[key];
  return isSyntaxNode(value) ? value : undefined;
};

export const nodesIn = (node: SyntaxNode, key: string): readonly SyntaxNode[] => {
  const value = node[key];
  return Array.isArray(value) ? value.filter(isSyntaxNode) : [];
};

const childrenOf = (node: SyntaxNode): readonly SyntaxNode[] =>
  Object.entries(node).flatMap(([key, value]) => {
    if (key === 'parent') return [];
    return Array.isArray(value) ? value.filter(isSyntaxNode) : [value].filter(isSyntaxNode);
  });

export function* everyNode(root: SyntaxNode): Generator<SyntaxNode> {
  const open = [root];
  for (let node = open.pop(); node !== undefined; node = open.pop()) {
    yield node;
    open.push(...childrenOf(node).toReversed());
  }
}

export const identifierName = (node: SyntaxNode | undefined): string | undefined =>
  node?.type === 'Identifier' ? String(node.name) : undefined;

export function rootName(node: SyntaxNode | undefined): string | undefined {
  let current = node;
  while (current?.type === 'MemberExpression') current = nodeIn(current, 'object');
  return identifierName(current);
}

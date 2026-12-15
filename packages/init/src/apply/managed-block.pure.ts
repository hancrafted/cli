import { blockSpan, renderBlock } from '../update/block.pure.ts';
import { relPath } from '../update/locator.pure.ts';
import type { Block } from './managed-block.types.ts';

export function applyManagedBlock(existing: string | undefined, block: Block): string {
  const locator = { kind: 'block', path: relPath(block.path), name: block.name ?? '', comment: block.comment } as const;
  const rendered = renderBlock(locator, block.body);
  if (!existing?.trim()) return `${rendered}\n`;
  const span = blockSpan(locator, existing);
  if (span === undefined) return `${existing.replace(/\n*$/, '\n\n')}${rendered}\n`;
  return `${existing.slice(0, span.from)}${rendered}${existing.slice(span.to)}`;
}

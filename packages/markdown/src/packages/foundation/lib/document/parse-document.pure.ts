import { frontmatterBlock } from '../frontmatter/frontmatter-block.pure.ts';
import { parseYamlDocument } from '../yaml/yaml-document.pure.ts';
import type { ParsedDocument } from './document.types.ts';

export function parseDocument(text: string): ParsedDocument {
  const block = frontmatterBlock(text);
  if (block.kind === 'absent') return { frontmatter: { kind: 'absent' }, body: block.body };
  if (block.kind === 'unterminated') return { frontmatter: { kind: 'unterminated' }, body: '' };

  const parsed = parseYamlDocument(block.text, 'empty-mapping');
  return {
    frontmatter: parsed.kind === 'mapping' ? { kind: 'mapping', data: parsed.document } : { kind: 'unparseable' },
    body: block.body,
  };
}

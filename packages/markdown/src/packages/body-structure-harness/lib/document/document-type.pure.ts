import type { Frontmatter } from '../../../foundation/read-corpus.ts';

export function documentTypeOf(frontmatter: Frontmatter): string | undefined {
  if (frontmatter.kind !== 'mapping') return undefined;
  const written = frontmatter.data.type;
  return typeof written === 'string' ? written : undefined;
}

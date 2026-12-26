import { Lexer } from 'marked';
import type { Frontmatter } from '../../../foundation/read-corpus.ts';
import { copiedField, copiedText } from './copied-text.pure.ts';
import type { CopiedText, EntryOutcome, EntrySource } from './entry.types.ts';

const BREAKS_A_LINK_TARGET = /[\s%#?&:<>()\\`]/g;

function percentEncoded(character: string): string {
  if (character === '(') return '%28';
  return character === ')' ? '%29' : encodeURIComponent(character);
}

function readableFields(frontmatter: Frontmatter): Readonly<Record<string, unknown>> | undefined {
  if (frontmatter.kind === 'mapping') return frontmatter.data;
  return frontmatter.kind === 'absent' ? {} : undefined;
}

function linkText(source: EntrySource, data: Readonly<Record<string, unknown>>): CopiedText {
  const copied = ['title', 'name'].map((field) => copiedField(data, field));
  return (
    copied.find(({ text, causes }) => text !== undefined || causes.length > 0) ??
    copiedText('name on disk', source.fallbackText)
  );
}

function linkTo(text: string, target: string): string {
  return `[${text}](${target.replace(BREAKS_A_LINK_TARGET, percentEncoded)})`;
}

function opensWithLink(content: string, link: string): boolean {
  const [first] = Lexer.lexInline(content);
  return first.type === 'link' && first.raw === link;
}

function fieldList(fields: readonly { readonly field: string; readonly text: string | undefined }[]): string {
  const present = fields.filter(({ text }) => text !== undefined).map(({ field, text }) => `${field}: ${text}`);
  return present.length === 0 ? '' : ` (${present.join(', ')})`;
}

export function indexEntry(source: EntrySource, entryFields: readonly string[]): EntryOutcome {
  const data = readableFields(source.frontmatter);
  if (data === undefined) return { kind: 'refused', causes: ['its frontmatter cannot be read'] };

  const linked = linkText(source, data);
  const description = copiedField(data, 'description');
  const fields = entryFields.map((field) => ({ field, ...copiedField(data, field) }));
  const causes = [linked, description, ...fields].flatMap((copied) => copied.causes);
  if (causes.length > 0) return { kind: 'refused', causes: [...new Set(causes)] };

  const link = linkTo(linked.text ?? '', source.target);
  const said = description.text === undefined ? '' : ` - ${description.text}`;
  const content = `${link}${said}${fieldList(fields)}`;
  return opensWithLink(content, link)
    ? { kind: 'entry', line: `- ${content}` }
    : { kind: 'refused', causes: [`its link text "${linked.text}" breaks the link`] };
}

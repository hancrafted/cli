import { Lexer } from 'marked';

import type { Frontmatter } from '../../../foundation/read-corpus.ts';
import { copiedField, copiedText, faultOf } from './copied-text.pure.ts';
import type { CopiedText, EntryOutcome, EntrySource, TextFault } from './entry.types.ts';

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
    copied.find(({ text, faults }) => text !== undefined || faults.length > 0) ??
    copiedText(undefined, source.fallbackText)
  );
}

function brokenLink(data: Readonly<Record<string, unknown>>, text: string | undefined): TextFault {
  const field = ['title', 'name'].find((name) => copiedField(data, name).text === text);
  return faultOf('INDEXES__LINK_BROKEN', field);
}

function refusedFor(source: EntrySource, faults: readonly TextFault[]): EntryOutcome {
  return { kind: 'refused', refusals: faults.map((fault) => ({ path: source.path, ...fault })) };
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
  if (data === undefined) return refusedFor(source, [{ refusal: 'INDEXES__FRONTMATTER_UNREADABLE' }]);

  const linked = linkText(source, data);
  const description = copiedField(data, 'description');
  const fields = entryFields.map((field) => ({ field, ...copiedField(data, field) }));
  const faults = [linked, description, ...fields].flatMap((copied) => copied.faults);
  if (faults.length > 0) return refusedFor(source, faults);

  const link = linkTo(linked.text ?? '', source.target);
  const said = description.text === undefined ? '' : ` - ${description.text}`;
  const content = `${link}${said}${fieldList(fields)}`;
  return opensWithLink(content, link)
    ? { kind: 'entry', line: `- ${content}` }
    : refusedFor(source, [brokenLink(data, linked.text)]);
}

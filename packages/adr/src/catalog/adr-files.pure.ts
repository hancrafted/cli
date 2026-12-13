import type { Members, ListedAdr } from './adr-files.types.ts';
import type { CatalogAdr } from './catalog.types.ts';

export const ADRS_FOLDER = 'adrs';

export function adrMembers(id: string, listing: readonly string[]): Members {
  const mine = listing.filter((file) => file.startsWith(`${id}-`));
  const markdown = mine.find((file) => file.endsWith('.md'));
  const rules = mine.find((file) => file.endsWith('.rules.ts'));
  const test = mine.find((file) => file.endsWith('.rules.test.ts'));
  if (!markdown || Boolean(rules) !== Boolean(test)) {
    const reason = `expected a .md, with both or neither of .rules.ts + .rules.test.ts, under ${ADRS_FOLDER}/; found [${mine.join(', ')}]`;
    return { kind: 'broken', reason: `${id}: ${reason}` };
  }
  return { kind: 'members', files: rules && test ? [markdown, rules, test] : [markdown] };
}

export function frontmatterValue(markdown: string, key: string): string {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
  const raw = new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm').exec(frontmatter)?.[1] ?? '';
  return raw.trim().replace(/^["']|["']$/g, '');
}

export function describeAdr({ id, pack, members }: ListedAdr, markdown: string): CatalogAdr {
  const paths = frontmatterValue(markdown, 'paths');
  return {
    id,
    title: frontmatterValue(markdown, 'title'),
    pack: pack.id,
    doc: members[0],
    files: members.map((file) => `${ADRS_FOLDER}/${file}`),
    scoped: paths !== '' && !/^\[\s*\]$/.test(paths),
  };
}

export function unlistedFiles(listing: readonly string[], adrs: readonly CatalogAdr[]): string[] {
  const listed = new Set(adrs.flatMap((adr) => adr.files.map((file) => file.slice(ADRS_FOLDER.length + 1))));
  return listing.filter((file) => !listed.has(file));
}

export const stemOf = (doc: string): string => doc.replace(/\.md$/, '');

export function unrecordedStems(history: readonly string[], adrs: readonly CatalogAdr[]): string[] {
  const recorded = new Set(history);
  return adrs.map((adr) => stemOf(adr.doc)).filter((stem) => !recorded.has(stem));
}

export function retiredStems(history: readonly string[], adrs: readonly CatalogAdr[]): string[] {
  const shipped = new Set(adrs.map((adr) => stemOf(adr.doc)));
  return history.filter((stem) => !shipped.has(stem));
}

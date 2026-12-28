import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const FENCED_BLOCK = /^ *(```|~~~)[\s\S]*?^ *\1/gm;
const CODE_SPAN = /`[^`\n]*`/g;
const LINK_TARGET = /\]\(\s*<?([^)\s>]+)|(?:href|src)="([^"]+)"|^\[[^\]]+\]:\s*(\S+)/gm;
const OUTSIDE = /^[a-z][a-z0-9+.-]*:/i;
const HEADING = /^#{1,6}\s+(.*?)\s*#*\s*$/gm;

function headingSlugs(text: string): Set<string> {
  const slugs = new Set<string>();
  for (const [, heading = ''] of text.replace(FENCED_BLOCK, '').matchAll(HEADING)) {
    const slug = heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replaceAll(' ', '-');
    let repeat = 0;
    while (slugs.has(repeat === 0 ? slug : `${slug}-${repeat}`)) repeat += 1;
    slugs.add(repeat === 0 ? slug : `${slug}-${repeat}`);
  }
  return slugs;
}

function relativeTargets(text: string): string[] {
  const prose = text.replace(FENCED_BLOCK, '').replace(CODE_SPAN, '');
  return [...prose.matchAll(LINK_TARGET)]
    .map(([, inline, attribute, reference]) => inline ?? attribute ?? reference ?? '')
    .filter((target) => !OUTSIDE.test(target));
}

function isDead(document: string, target: string): boolean {
  const [path = '', anchor] = target.split('#');
  const file = path === '' ? document : join(dirname(document), decodeURIComponent(path));
  if (!existsSync(file)) return true;
  return anchor !== undefined && file.endsWith('.md') && !headingSlugs(readFileSync(file, 'utf8')).has(anchor);
}

function problemsOf(pattern: string): string[] {
  const documents = globSync(pattern).toSorted();
  if (documents.length === 0) return [`${pattern}: matches no document`];
  return documents.flatMap((document) =>
    relativeTargets(readFileSync(document, 'utf8'))
      .filter((target) => isDead(document, target))
      .map((target) => `${document}: dead link ${target}`),
  );
}

const patterns = process.argv.slice(2);
const problems = patterns.length === 0 ? ['name at least one document'] : patterns.flatMap(problemsOf);
for (const problem of problems) console.error(problem);
process.exitCode = problems.length === 0 ? 0 : 1;

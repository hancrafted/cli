export function githubSlugs(markdown: string): Set<string> {
  const slugs = new Set<string>();
  const seen = new Map<string, number>();
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*(?:```|~~~)/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const base = heading[1]
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.add(count === 0 ? base : `${base}-${count}`);
  }
  return slugs;
}

export function decisionHas(markdown: string, section: number, item: number | null): boolean {
  const decision = /^## Decision\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(markdown)?.[1] ?? '';
  const anchor = new RegExp(`^### ${section}\\.\\s[^\\n]*$([\\s\\S]*?)(?=^### |(?![\\s\\S]))`, 'm').exec(decision);
  if (!anchor) return false;
  return item === null || new RegExp(`^${item}\\.\\s`, 'm').test(anchor[1]);
}

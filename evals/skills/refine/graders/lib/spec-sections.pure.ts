const SPEC_FILE = 'spec.md';
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const SECTION_HEADING = /^## /;

export const specPathOf = (files: Readonly<Record<string, string>>): string | undefined =>
  Object.keys(files).find((file) => file === SPEC_FILE || file.endsWith(`/${SPEC_FILE}`));

export function sectionOf(spec: string, title: string): string | undefined {
  const lines = spec.replace(HTML_COMMENT, '').split('\n');
  const start = lines.findIndex((line) => line.trim() === `## ${title}`);
  if (start === -1) return undefined;
  const end = lines.findIndex((line, index) => index > start && SECTION_HEADING.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end).join('\n');
}

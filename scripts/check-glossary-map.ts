import { existsSync, globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const MAP = 'GLOSSARY-MAP.md';
const CONFIG = 'markdown-harness.config.yaml';
const TECHNICAL_PACKAGES = new Set(['cli', 'host', 'kernel']);

const domains = globSync('packages/*/package.json')
  .map((path) => basename(dirname(path)))
  .filter((name) => !TECHNICAL_PACKAGES.has(name))
  .toSorted();
const linesOf = (path: string): string[] => (existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []);
const links = linesOf(MAP).filter((line) => line.startsWith('- ['));
const governed = new Set(linesOf(CONFIG).map((line) => line.trim()));
const glossaries = ['GLOSSARY.md', ...domains.map((domain) => `packages/${domain}/GLOSSARY.md`)];

const ungoverned = domains
  .filter((domain) => !governed.has(`- packages/${domain}/`))
  .map((domain) => `${CONFIG}: the glossary rule does not list packages/${domain}/`);
const problems = glossaries.flatMap((glossary) => [
  ...(existsSync(glossary) ? [] : [`${glossary}: does not exist`]),
  ...(links.some((line) => line.includes(`](${glossary})`)) ? [] : [`${MAP}: does not link ${glossary}`]),
]);
problems.push(...ungoverned);
for (const problem of problems) console.error(problem);
process.exitCode = problems.length === 0 ? 0 : 1;

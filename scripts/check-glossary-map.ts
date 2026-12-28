import { existsSync, globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const MAP = 'GLOSSARY-MAP.md';
const TECHNICAL_PACKAGES = new Set(['cli', 'host', 'kernel']);

const domains = globSync('packages/*/package.json')
  .map((path) => basename(dirname(path)))
  .filter((name) => !TECHNICAL_PACKAGES.has(name))
  .toSorted();
const map = existsSync(MAP) ? readFileSync(MAP, 'utf8') : '';
const glossaries = ['GLOSSARY.md', ...domains.map((domain) => `packages/${domain}/GLOSSARY.md`)];

const problems = glossaries.flatMap((glossary) => [
  ...(existsSync(glossary) ? [] : [`${glossary}: does not exist`]),
  ...(map.includes(`](${glossary})`) ? [] : [`${MAP}: does not link ${glossary}`]),
]);
for (const problem of problems) console.error(problem);
process.exitCode = problems.length === 0 ? 0 : 1;

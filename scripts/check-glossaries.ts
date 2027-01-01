import { existsSync, globSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const CONFIG = 'markdown-harness.config.yaml';
const TECHNICAL_PACKAGES = new Set(['cli', 'config', 'host', 'kernel']);

const domains = globSync('packages/*/package.json')
  .map((path) => basename(dirname(path)))
  .filter((name) => !TECHNICAL_PACKAGES.has(name))
  .toSorted();
const linesOf = (path: string): string[] => (existsSync(path) ? readFileSync(path, 'utf8').split('\n') : []);
const governed = new Set(linesOf(CONFIG).map((line) => line.trim()));
const glossaries = ['GLOSSARY.md', ...domains.map((domain) => `packages/${domain}/GLOSSARY.md`)];

const skills = globSync('skills/**/GLOSSARY.md').map(dirname).toSorted();
const ungoverned = [...domains.map((domain) => `packages/${domain}`), ...skills]
  .filter((folder) => !governed.has(`- ${folder}/`))
  .map((folder) => `${CONFIG}: the glossary rule does not list ${folder}/`);
const missing = glossaries.filter((glossary) => !existsSync(glossary)).map((glossary) => `${glossary}: does not exist`);
const problems = [...missing, ...ungoverned];
for (const problem of problems) console.error(problem);
process.exitCode = problems.length === 0 ? 0 : 1;

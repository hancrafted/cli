import { mkdirSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';

import { kitCopies, staleCopies } from './grader-kit.ts';

const root = process.cwd();
const copies = kitCopies(root);

function check(): number {
  const stale = staleCopies(root, copies);
  for (const line of stale) console.error(line);
  if (stale.length > 0) console.error('the grader kit copies are out of date: run npm run gen:grader-kit');
  return stale.length === 0 ? 0 : 1;
}

function generate(): number {
  for (const [path, contents] of Object.entries(copies)) {
    mkdirSync(posix.dirname(posix.join(root, path)), { recursive: true });
    writeFileSync(posix.join(root, path), contents);
  }
  return 0;
}

process.exitCode = process.argv.includes('--check') ? check() : generate();

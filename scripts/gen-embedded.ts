import { readFileSync, writeFileSync } from 'node:fs';

import { describeDrift, GENERATED_FILE, listAssets, renderEmbedded } from './embedded-table.ts';

const root = process.cwd();
const ids = listAssets(root);
const expected = renderEmbedded(ids);

function currentTable(): string | undefined {
  try {
    return readFileSync(GENERATED_FILE, 'utf8');
  } catch {
    return undefined;
  }
}

function check(): number {
  const current = currentTable();
  if (current === expected) return 0;
  for (const line of describeDrift(current, ids)) console.error(line);
  console.error(`${GENERATED_FILE} is out of date: run npm run gen:embedded`);
  return 1;
}

function generate(): number {
  writeFileSync(GENERATED_FILE, expected);
  console.log(`${GENERATED_FILE}: ${ids.length} assets`);
  return 0;
}

process.exitCode = process.argv.includes('--check') ? check() : generate();

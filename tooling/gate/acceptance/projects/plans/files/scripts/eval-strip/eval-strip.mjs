import { appendFileSync } from 'node:fs';

appendFileSync('.git/commands', `node scripts/eval-strip/eval-strip.mjs ${process.argv.slice(2).join(' ')}\n`);

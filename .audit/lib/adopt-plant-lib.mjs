import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const auditDirectory = join(dirname(new URL(import.meta.url).pathname), '..');
const REMOVED = ['plant', 'swap', 'plantswap', 'edit', 'baseline', 'retired'];
const FORMATS = {
  'u1-planted-reds.sh': 'bare',
  'u2e-b-planted-reds.sh': 'vitest',
  'u2f-b-planted-reds.sh': 'vitest',
  'u3i-fix-adr-planted-reds.sh': 'plain',
  'u3i-hadr-split-planted-reds.sh': 'plain',
  'u3i-heartbeat-planted-reds.sh': 'plain',
  'u4-planted-reds.sh': 'plain',
};
const RENAMED_CALLS = { 'u3i-heartbeat-planted-reds.sh': [[/^plant /, 'plantswap ']] , 'u2f-b-planted-reds.sh': [[/\bedit /g, 'swap ']] };
const HEADER = [
  'AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
  'cd "$AUDIT_DIR/.." || exit 9',
  '. "$AUDIT_DIR/lib/plant.sh"',
];
const CD_LINE = /^cd "\$\((dirname "\$0"\)\/\.\.|git rev-parse --show-toplevel)"\)? \|\| exit 9$/;
const DIRTY_GUARD = /^\[ -z "\$\(git status --porcelain [^)]*\)" \] \|\| \{ echo "commit or stash/;

function removeFunctions(lines) {
  const kept = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = /^([a-z_]+)\(\) \{(.*)$/.exec(line);
    if (match && REMOVED.includes(match[1])) {
      const rest = match[2].trim();
      if (rest !== '' && !rest.startsWith('#')) continue;
      while (!/^\}/.test(lines[index])) index += 1;
      continue;
    }
    if (/^export -f swap$/.test(line)) continue;
    kept.push(line);
  }
  return kept;
}

function adopt(name, text) {
  const lines = text.split('\n');
  const cdIndex = lines.findIndex((line) => CD_LINE.test(line) || /^cd "\$\(dirname "\$0"\)\/\.\." \|\| exit 9$/.test(line) || /^cd "\$\(git rev-parse --show-toplevel\)" \|\| exit 9$/.test(line));
  if (cdIndex < 0) throw new Error(`${name}: no cd line`);
  lines.splice(cdIndex, 1, ...HEADER);
  const format = FORMATS[name];
  if (format) lines.splice(cdIndex + HEADER.length, 0, `PLANT_FORMAT=${format}`);
  let result = removeFunctions(lines).filter((line) => !DIRTY_GUARD.test(line));
  for (const [pattern, replacement] of RENAMED_CALLS[name] ?? []) result = result.map((line) => line.replace(pattern, replacement));
  if (name === 'u1-planted-reds.sh') result = result.map((line) => line.replace(/^plant ('[^']*') /, "plant $1 - "));
  return result.join('\n');
}

for (const name of readdirSync(auditDirectory).filter((entry) => entry.endsWith('planted-reds.sh'))) {
  const path = join(auditDirectory, name);
  const before = readFileSync(path, 'utf8');
  if (before.includes('lib/plant.sh')) continue;
  writeFileSync(path, adopt(name, before));
}

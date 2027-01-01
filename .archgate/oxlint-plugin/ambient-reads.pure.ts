import { bannedTextIn } from './banned-text.pure.ts';
import { lineOf } from './comments.pure.ts';
import type { BannedText, CodeRule } from './plugin.types.ts';

const PURE_FILE = /\.pure\.[cm]?[jt]sx?$/;
const PROVENANCE = '(HMOD-004 [pure-no-ambient-reads])';

// decision: HMOD-004 §2
const AMBIENT_READS: readonly BannedText[] = [
  { pattern: /\bMath\.random\b/, what: 'ambient randomness' },
  { pattern: /\bDate\.now\b|\bperformance\.now\b|\bnew Date\s*\(\s*\)/, what: 'a clock read' },
  { pattern: /\bnew Date\s*\(\s*\.\.\./, what: 'a Date constructor with a hidden arity' },
  {
    pattern:
      /\.(?:getFullYear|getMonth|getDate|getDay|getHours|getMinutes|getSeconds|getMilliseconds|getTimezoneOffset|toLocale\w*)\s*\(/,
    what: 'a host time zone or locale read',
  },
  { pattern: /\bIntl\.|\bglobalThis\b|\bprocess\.|\bwindow\.|\bReflect\.construct\b/, what: 'a host read' },
  { pattern: /\b(?:Math|Date)\s*\[|=\s*(?:Math|Date)\s*;/, what: 'an evasion of the Math or Date bans' },
  { pattern: /\b(?:path|posix|win32)\.resolve\b/, what: 'a working-directory read' },
];
const RESOLVE_IMPORT = /\bimport\s*\{[^}]*\bresolve\b[^}]*\}\s*from\s*['"](?:node:)?path\b/g;

export const pureNoAmbientReads: CodeRule = {
  covers: ({ path }) => PURE_FILE.test(path),
  check({ text }, program) {
    const imports = [...text.matchAll(RESOLVE_IMPORT)].map(({ index }) => ({
      line: lineOf(text, index),
      message: `'resolve' imported from node:path is a working-directory read — take the resolved path as an argument ${PROVENANCE}.`,
    }));
    const advice = `take the value as an argument ${PROVENANCE}`;
    return [...imports, ...bannedTextIn(text, program, { texts: AMBIENT_READS, advice })];
  },
};

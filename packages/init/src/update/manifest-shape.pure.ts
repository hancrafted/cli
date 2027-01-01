import type { Hash } from '@hancrafted/kernel';

import { canonical } from './canonical.pure.ts';
import { digester } from './digest.pure.ts';
import { partKey, relPath } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import type { Manifest } from './manifest.types.ts';
import type { Digest, Locator, PartKey } from './part.types.ts';

export const MANIFEST_SHAPES = [
  { version: '0.2.0', signature: 'sha256:2263e75ec6fb292d7f2aca851d0c5fe379b189dcdc2a8fc4780417cf79e42097' },
] as const;

const PROBE_BINARY = '99.0.0';

const digestOf = (digit: string): Digest => `sha256:${digit.repeat(64)}` as Digest;

const PROBE_LOCATORS: readonly Locator[] = [
  { kind: 'file', path: relPath('a%b#c=d.json') },
  { kind: 'link', path: relPath('.claude/rules/x.md') },
  { kind: 'block', path: relPath('AGENTS.md'), name: 'checks', comment: 'html' },
  { kind: 'block', path: relPath('.npmrc'), name: '', comment: 'hash' },
  { kind: 'json', path: relPath('package.json'), pointer: '/scripts/a~1b=c#d%e' },
  { kind: 'jsonItem', path: relPath('.claude/settings.json'), pointer: '/permissions/allow', item: 'Bash(a=b #c)' },
  { kind: 'line', path: relPath('.gitignore'), line: 'node_modules/' },
  { kind: 'skill', name: 'drive' },
];

const PROBE_TEXTS: Readonly<Record<Locator['kind'], string>> = {
  file: '{\r\n  "a": 1\r\n}\r\n',
  link: '../../.archgate/adrs/x.md',
  block: 'line one\r\nline two\n',
  json: '"a b"',
  jsonItem: 'Bash(a=b #c)',
  line: 'node_modules/',
  skill: '{"source":"o/r","ref":"main","computedHash":"h"}',
};

function probeManifest(): Manifest {
  const keys = PROBE_LOCATORS.map(partKey);
  const parts: Record<PartKey, Manifest['parts'][PartKey]> = {
    [keys[0]]: { policy: 'tool', digest: digestOf('a') },
    [keys[1]]: { policy: 'union', digest: digestOf('b') },
    [keys[2]]: { policy: 'tool', digest: digestOf('c'), comment: 'html' },
    [keys[3]]: { policy: 'seed', digest: digestOf('d'), comment: 'hash' },
    [keys[4]]: { policy: 'kept' },
  };
  return { schema: 1, writer: '0.2.0', parts, labels: { pending: digestOf('e') } };
}

const VALID = digestOf('f');

const REFUSALS: readonly string[] = [
  `{"schema":1,"writer":"0.2.0","parts":{},"extra":1}`,
  `{"schema":2,"writer":"0.2.0","parts":{}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"file:a":{"policy":"tool"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"file:a":{"policy":"kept","digest":"${VALID}"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"file:a":{"policy":"tool","digest":"${VALID}","comment":"html"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"block:a#b":{"policy":"tool","digest":"${VALID}"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"block:a#b":{"policy":"tool","digest":"${VALID}","comment":"xml"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"tree:a":{"policy":"tool","digest":"${VALID}"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"file:a":{"policy":"owned","digest":"${VALID}"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{"file:a":{"policy":"tool","digest":"${VALID}","tree":"${VALID}"}}}`,
  `{"schema":1,"writer":"0.2.0","parts":{},"labels":"${VALID}"}`,
  `{"schema":1,"writer":"0.2.0","parts":{},"labels":{"pending":"${VALID}","done":true}}`,
];

function refused(text: string): boolean {
  try {
    parseManifest(text, PROBE_BINARY);
    return false;
  } catch {
    return true;
  }
}

export function manifestShape(hash: Hash): string {
  const written = serializeManifest(probeManifest());
  const digest = digester(hash);
  return JSON.stringify({
    written,
    readBack: serializeManifest(parseManifest(written, PROBE_BINARY)),
    keys: PROBE_LOCATORS.map(partKey),
    canonical: PROBE_LOCATORS.map((locator) => canonical(locator, PROBE_TEXTS[locator.kind])),
    refused: REFUSALS.map(refused),
    digests: PROBE_LOCATORS.map((locator) => digest(canonical(locator, PROBE_TEXTS[locator.kind]))),
  });
}

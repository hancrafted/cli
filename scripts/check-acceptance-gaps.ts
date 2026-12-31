import { createHash } from 'node:crypto';

import { refusalsOf } from './acceptance-lock.ts';

const suite = 'packages/slots/acceptance';
const testPath = `${suite}/pool.acceptance.test.ts`;
const paths = [testPath, `${suite}/projects/pool/files/pool.test.ts`];
const states = ['', '.fails'].flatMap((modifier) =>
  ['it', 'it.fails', 'test', 'test.fails', 'a', 'b'].map((expected) => ({ modifier, expected })),
);
const failures = new Map<string, string>();
let checkedCount = 0;
let failureCount = 0;

const contexts = paths.flatMap((path) =>
  ['it', 'test'].flatMap((call) => ["'", '"', '`'].map((quote) => ({ path, call, quote }))),
);
for (const { path, call, quote } of contexts) {
  const examples = states.map(({ modifier, expected }) => {
    const text = `${call}${modifier}('output', () => { expect(output).toBe(${quote}${expected}${quote}); });`;
    return { modifier, expected, text, files: new Map([[path, { kind: 'text' as const, text }]]) };
  });
  const pairs = examples.flatMap((base) => examples.map((head) => ({ base, head })));
  for (const { base, head } of pairs) {
    const closesGap = path === testPath && base.modifier === '.fails' && head.modifier === '';
    const allowed = base.expected === head.expected && (base.modifier === head.modifier || closesGap);
    const refusals = refusalsOf({
      base: base.files,
      head: head.files,
      approvals: [],
      sha256Of: (text) => createHash('sha256').update(text, 'latin1').digest('hex'),
    });
    checkedCount++;
    const refused = refusals.length === 1 && refusals[0]?.path === path && refusals[0].what === 'changed';
    if (allowed ? refusals.length === 0 : refused) continue;
    failureCount++;
    const reason = allowed
      ? 'unexpected refusal'
      : base.expected !== head.expected
        ? 'expected text changed'
        : 'test modifier changed';
    const key = `${path}: ${reason}`;
    if (!failures.has(key))
      failures.set(key, `base: ${base.text}\nhead: ${head.text}\nrefusals: ${JSON.stringify(refusals)}`);
  }
}

for (const [reason, example] of failures) console.error(`${reason}\n${example}`);
console.log(`${failureCount} mismatches in ${checkedCount} comparisons`);
if (failureCount > 0 || checkedCount !== 1728) process.exitCode = 1;

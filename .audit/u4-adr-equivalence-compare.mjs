import { readFileSync } from 'node:fs';

const [, , directory] = process.argv;

const read = (name) => {
  try {
    return readFileSync(`${directory}/${name}`, 'utf8');
  } catch {
    return '';
  }
};

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const violationsOf = (report) =>
  new Set(
    (report?.results ?? []).flatMap((result) =>
      (result.violations ?? []).map((violation) => `${result.adrId}/${result.ruleId} ${violation.file ?? '-'}:${violation.line ?? '-'}`),
    ),
  );

const EXPECTED = { 0: 0, 1: 1, 2: 1 };
const mapped = (code) => EXPECTED[code] ?? 3;
const ARCHGATE_SCAN_WARNING = /^warn: ADR \S+: Resolved \d+ files /;
const HANCRAFTED_HINT = /^adr check: the rules above name their ADR;/;
const stderrLines = (text, dropped) =>
  text
    .split('\n')
    .filter((line) => !ARCHGATE_SCAN_WARNING.test(line) && !dropped.test(line))
    .join('\n');
const NOTHING = /$^/;
const stripTiming = (text) => text.replace(/\(\d+(\.\d+)?m?s\)/g, '(T)').replace(/"durationMs":[\d.]+/g, '"durationMs":T');

const archgate = parse(read('archgate.json'));
const hancrafted = parse(read('hancrafted.json'));
const archgateRaw = Number(read('archgate.code'));
const archgateCode = mapped(archgateRaw);
const bareRaw = Number(read('archgate-bare.code'));
const hancraftedCode = Number(read('hancrafted.code'));
const consoleCode = Number(read('hancrafted-console.code'));
const a = violationsOf(archgate);
const b = violationsOf(hancrafted);
const onlyA = [...a].filter((item) => !b.has(item));
const onlyB = [...b].filter((item) => !a.has(item));
const consoleSame = stripTiming(read('archgate-console.out')) === stripTiming(read('hancrafted-console.out'));
const stderrSame =
  stderrLines(read('archgate.err'), NOTHING) === stderrLines(read('hancrafted.err'), NOTHING) &&
  stderrLines(read('archgate-console.err'), NOTHING) === stderrLines(read('hancrafted-console.err'), HANCRAFTED_HINT);
const parsed = archgate !== undefined && hancrafted !== undefined;
const same =
  parsed &&
  archgateCode === hancraftedCode &&
  archgateCode === consoleCode &&
  onlyA.length === 0 &&
  onlyB.length === 0 &&
  consoleSame &&
  stderrSame &&
  archgate.pass === hancrafted.pass &&
  archgate.total === hancrafted.total &&
  archgate.failed === hancrafted.failed;

const fields = [
  archgateRaw,
  hancraftedCode,
  consoleCode,
  archgate?.total ?? 'unparsed',
  archgate?.failed ?? 'unparsed',
  a.size,
  b.size,
  onlyA.length,
  onlyB.length,
  consoleSame,
  stderrSame,
  bareRaw,
  same ? 'EQUAL' : 'DIFFERENT',
];
process.stdout.write(`${fields.join('\t')}\n`);
for (const item of onlyA) process.stderr.write(`  only archgate: ${item}\n`);
for (const item of onlyB) process.stderr.write(`  only hancrafted: ${item}\n`);

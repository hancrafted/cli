import { readFileSync } from 'node:fs';

const [, , file] = process.argv;
const run = JSON.parse(readFileSync(file, 'utf8'));

const cell = (value) => JSON.stringify(value ?? null);

const graders = (result) =>
  (result.gradingResult?.componentResults ?? [])
    .map((component) => `${component.assertion?.value}=${component.pass}:${component.reason}`)
    .sort()
    .join(' | ');

const spanNames = Object.fromEntries(
  (run.traces ?? []).map((trace) => [
    trace.traceId,
    trace.spans
      .map((span) => span.name)
      .sort()
      .join(','),
  ]),
);

const row = (result) => {
  const metadata = result.metadata ?? {};
  return [
    result.provider?.label ?? result.provider?.id,
    metadata.id,
    result.success,
    result.score,
    cell(result.response?.output),
    graders(result),
    cell(metadata.toolCalls),
    metadata.toolCallsObserved,
    cell(metadata.files),
    metadata.exitCode,
    metadata.timedOut,
    cell(result.error),
    spanNames[result.traceId] ?? '',
  ].join('\t');
};

const header = [
  'provider',
  'case',
  'success',
  'score',
  'output',
  'graders',
  'toolCalls',
  'toolCallsObserved',
  'files',
  'exitCode',
  'timedOut',
  'error',
  'spans',
];
const rows = run.results.results.map(row).sort();
process.stdout.write(`${[header.join('\t'), ...rows].join('\n')}\n`);

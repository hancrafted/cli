import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { temporaryFolder } from '../../../../tooling/suites/acceptance/support/hancrafted.ts';
import { writeProgram } from './offline-run.ts';

type Assertion = Readonly<Record<string, unknown>>;
type Files = Readonly<Record<string, string>>;

export interface StandIn {
  readonly program: string;
  readonly calls: () => { folder: string; arguments: string[] }[];
}

const readCall = (path: string) => {
  const [folder = '', ...rest] = readFileSync(path, 'utf8').split('\0').slice(0, -1);
  return { folder, arguments: rest };
};

export function standIn(body: string): StandIn {
  const records = temporaryFolder();
  const record = `printf '%s\\0' "$(pwd -P)" "$@" > "$(mktemp '${records}/XXXXXXXX')"`;
  return {
    program: writeProgram(join(temporaryFolder(), 'stand-in.sh'), `#!/bin/bash\n${record}\n${body}\n`),
    calls: () => readdirSync(records).map((name) => readCall(join(records, name))),
  };
}

export const whenAskedFor = (text: string, body: string): string =>
  `case "$*" in *'${text}'*)\n${body}\nexit 0 ;; esac`;

const streamLine = (event: Readonly<Record<string, unknown>>): string =>
  `printf '%s\\n' ${JSON.stringify(JSON.stringify(event))}`;

export const claudeReply = (text: string): string => streamLine({ type: 'result', is_error: false, result: text });

export const claudeToolCall = (name: string, input: Readonly<Record<string, string>>): string =>
  streamLine({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name, input }] } });

export const numberedClaude = (): StandIn => {
  const counter = temporaryFolder();
  return standIn(
    `n=1\nwhile ! mkdir "${counter}/$n" 2>/dev/null; do n=$((n+1)); done\n${claudeReply('reply number $n')}`,
  );
};

export const judgeVerdict = (pass: boolean, reason: string): string =>
  `printf '%s' '${JSON.stringify({ pass, score: pass ? 1 : 0, reason })}'`;

export const codeGrader = (name: string): Assertion => ({
  type: 'javascript',
  value: `file://graders/code/${name}/grade.ts`,
});

const graderFile = (name: string, body: string): Files => ({
  [`graders/code/${name}/grade.ts`]: `export default (output, context) => (${body});\n`,
});

export const graderThatSays = (name: string, pass: boolean, reason: string): Files =>
  graderFile(name, JSON.stringify({ pass, score: pass ? 1 : 0, reason }));

export const graderThatCannotGrade = (name: string): Files =>
  graderFile(
    name,
    JSON.stringify({ pass: true, score: 1, reason: 'not graded: no mood', metadata: { outcome: 'not-graded' } }),
  );

export const graderThatShowsItsInput = (name: string): Files =>
  graderFile(name, '{ pass: true, score: 1, reason: JSON.stringify(context.metadata) }');

import type { EachResponse, EachRunResponse } from '../../../response-contract/index.ts';
import { eachResponse, serializeResponse } from '../../../response-contract/index.ts';
import { CANNOT_REPORT, CORPUS_IS_WRONG, NOTHING_WRONG } from '../run/exit-codes.pure.ts';
import type { ExitCode } from '../run/exit-codes.types.ts';
import type { EachAnswer, EachRun, EachTermination } from './each.types.ts';

function worstCode(runs: readonly EachRunResponse[]): ExitCode {
  const worst = Math.max(NOTHING_WRONG, ...runs.map((run) => run.exit));
  return worst === CANNOT_REPORT ? CANNOT_REPORT : worst === CORPUS_IS_WRONG ? CORPUS_IS_WRONG : NOTHING_WRONG;
}

function governsNothing(response: EachRunResponse['response']): boolean {
  if (response === null || response.command !== 'check') return false;
  return 'summary' in response.result && response.result.summary.governedFiles === 0;
}

function answered(run: EachRun): EachRunResponse {
  const response = run.stdout === '' ? null : (JSON.parse(run.stdout) as EachRunResponse['response']);
  const empty = governsNothing(response);
  return {
    root: run.root,
    config: run.config,
    exit: empty ? CORPUS_IS_WRONG : run.code,
    ...(empty ? { governsNothing: true as const } : {}),
    response,
  };
}

function attributed({ root, config, stderr }: EachRun): string {
  return stderr
    .split('\n')
    .map((line, index, lines) => {
      if (line === '' && index === lines.length - 1) return '';
      return line.startsWith(`${config}:`) ? `${line}\n` : `${root}: ${line}\n`;
    })
    .join('');
}

function governsNothingLine(answer: EachRunResponse): string {
  return answer.governsNothing === true
    ? `${answer.root}: ${answer.config} governs no file (design-ADR 0012 §5); move or scope the config\n`
    : '';
}

export function eachTermination(folder: string, { runs, ungoverned }: EachAnswer): EachTermination {
  const pairs = runs.map((run) => ({ run, answer: answered(run) }));
  const body: EachResponse = eachResponse(
    { each: folder },
    pairs.map(({ answer }) => answer),
    ungoverned,
  );
  return {
    stdout: serializeResponse(body),
    stderr: pairs.map(({ run, answer }) => attributed(run) + governsNothingLine(answer)).join(''),
    code: worstCode(body.runs),
  };
}

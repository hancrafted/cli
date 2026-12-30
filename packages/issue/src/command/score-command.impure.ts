import type { AbsolutePath, ExitCode } from '@hancrafted/kernel';
import { notRunIn } from '../score/agent-run.pure.ts';
import { hashesThatDiffer } from '../score/differences.pure.ts';
import { caughtOf, neverMissMet } from '../score/never-miss.pure.ts';
import { reportOf } from '../score/report.pure.ts';
import type { ScoreResult } from '../score/score.types.ts';
import { barsMet, talliesOf } from '../score/tally.pure.ts';
import { printable } from './printable.pure.ts';
import { SCORE_USAGE } from './score-args.pure.ts';
import type { Plan, ScoreRequest } from './score-command.types.ts';
import { writeStandings } from './score-standings.impure.ts';
import { askedJev, measured } from './score-measure.impure.ts';
import { planOf } from './score-plan.impure.ts';

const clean = (_key: string, value: unknown): unknown => (typeof value === 'string' ? printable(value) : value);

function report({ io, args, ports }: ScoreRequest, plan: Plan, result: ScoreResult): ExitCode {
  const { set, corrections, config, file, hashes, neverMiss, notScored } = plan;
  const scored = { set, corrections, config, neverMiss, notScored, result, differs: hashesThatDiffer(result, hashes) };
  const text = reportOf(scored);
  const scores = talliesOf(scored);
  const caught = caughtOf(scored);
  const markdown = `${file.replace(/\.json$/, '')}.md`;
  const judged = { differs: scored.differs, scores, neverMiss: caught, notScored, notRun: notRunIn(result, set) };
  io.out(args.json ? `${JSON.stringify({ file, ...result, ...judged }, clean)}\n` : text);
  ports.fs.write(markdown as AbsolutePath, text);
  io.err(`issue score: result ${printable(file)}, report ${printable(markdown)}\n`);
  return barsMet(scores) && neverMissMet(caught) ? 0 : 1;
}

async function resultOf(request: ScoreRequest, plan: Plan): Promise<ScoreResult> {
  const { args } = request;
  if (args.mode === 'run' || args.mode === 'continue') return measured({ ...request, args }, plan);
  return args.mode === 'jev' ? askedJev(request, plan) : plan.result;
}

function failed({ io }: ScoreRequest, error: unknown, usage = ''): ExitCode {
  const message = error instanceof Error ? error.message : String(error);
  const lines = message.split('\n').map((line) => `issue score: ${printable(line)}\n`);
  io.err(`${lines.join('')}${usage}`);
  return 2;
}

export async function score(request: ScoreRequest): Promise<ExitCode> {
  let plan: Plan;
  try {
    plan = await planOf(request);
  } catch (error) {
    return failed(request, error, `${SCORE_USAGE}\n`);
  }
  try {
    const result = await resultOf(request, plan);
    const code = report(request, plan, result);
    await writeStandings(request, plan, result);
    return code;
  } catch (error) {
    return failed(request, error);
  }
}

import type { AbsolutePath, ExitCode } from '@hancrafted/kernel';
import { printable } from '../command/printable.pure.ts';
import { writeStandings } from '../command/score-standings.impure.ts';
import { fileToLock, underLock } from '../command/under-lock.impure.ts';
import { barsOf } from './bars.pure.ts';
import type { ChecksPlan, ChecksRequest } from './checks-command.types.ts';
import { measuredChecks } from './checks-measure.impure.ts';
import { checksPlan } from './checks-plan.impure.ts';
import { publicValues, wholeText } from './public-run.pure.ts';
import { CHECKS_USAGE } from './replay-args.pure.ts';
import type { ReplayResult } from './replay-result.types.ts';
import { replayReport } from './report.pure.ts';
import { hashesThatDiffer } from '../score/differences.pure.ts';

function report(request: ChecksRequest, plan: ChecksPlan, result: ReplayResult): ExitCode {
  const { io, args, ports } = request;
  const { set, solved, hashes, file } = plan;
  const names = ports.machine.names();
  const scored = {
    set,
    solved,
    result,
    differs: hashesThatDiffer(result, hashes),
    hashOf: (script: string) => ports.hash.sha256(script),
    names,
  };
  const text = wholeText(replayReport(scored), names);
  const bars = barsOf(scored);
  const markdown = `${file.replace(/\.json$/, '')}.md`;
  const printed = publicValues({ ...result, differs: scored.differs, bars }, names);
  io.out(args.json ? `${JSON.stringify({ file, ...printed })}\n` : text);
  ports.fs.write(markdown as AbsolutePath, text);
  io.err(`issue score: result ${printable(file)}, report ${printable(markdown)}\n`);
  return bars.every(({ met }) => met) ? 0 : 1;
}

const resultOf = async (request: ChecksRequest, plan: ChecksPlan): Promise<ReplayResult> => {
  const { args } = request;
  return args.mode === 'rescore' ? plan.result : measuredChecks({ ...request, args }, plan);
};

export function scoreChecks(request: ChecksRequest): Promise<ExitCode> {
  const { args } = request;
  const changes = args.mode === 'continue';
  return underLock(request, {
    usage: CHECKS_USAGE,
    stored: changes ? fileToLock(request, args.result) : undefined,
    starts: args.mode === 'run',
    plan: () => checksPlan(request),
    async work(plan) {
      const result = await resultOf(request, plan);
      const code = report(request, plan, result);
      await writeStandings(request, plan, result);
      return code;
    },
  });
}

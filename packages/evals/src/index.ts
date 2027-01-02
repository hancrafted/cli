import type { Command, Io, Lease, Outcome } from '@hancrafted/kernel';

import { inside } from '../evals/harness/absolute.pure.ts';
import { InvalidCall } from '../evals/harness/invalid-call.pure.ts';
import { exportRun } from '../evals/harness/phoenix/export.ts';
import { HELP, parseInvocation, type Invocation } from '../evals/harness/promptfoo/command-args.pure.ts';
import { answerJudgeCall } from '../evals/harness/promptfoo/judge-call.ts';
import { answerProviderCall } from '../evals/harness/promptfoo/provider-call.ts';
import { runEval, type Surroundings } from '../evals/harness/promptfoo/run.ts';
import { parseJudgeCall, parseProviderCall } from '../evals/harness/promptfoo/shim-protocol.pure.ts';
import { sayWhenThePoolIsOff, underAgentSlot } from './lib/agent-slot.impure.ts';
import type { EvalPorts, EvalSettings } from './lib/eval-ports.types.ts';
import type { EvalsConfig } from './lib/evals-config.types.ts';

export { agentLaunchSettingsOf } from '../evals/harness/launch-settings.pure.ts';
export { EVALS_SECTION } from './lib/evals-section.pure.ts';
export type { EvalsConfig } from './lib/evals-config.types.ts';
export type { EvalPorts, EvalSettings } from './lib/eval-ports.types.ts';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function answerOnStdout(io: Io, answer: (text: string) => Promise<unknown>): Promise<Outcome> {
  try {
    io.out(JSON.stringify(await answer(await io.readStdin())));
  } catch (error) {
    io.out(JSON.stringify({ error: messageOf(error) }));
  }
  return 'succeeded';
}

interface Performance extends Surroundings {
  readonly ports: EvalPorts;
}

async function perform(performance: Performance, invocation: Invocation): Promise<Outcome> {
  const { ports, settings, io, cwd, suiteFolders } = performance;
  switch (invocation.kind) {
    case 'help':
      io.out(HELP);
      return 'succeeded';
    case 'provider':
      return answerOnStdout(io, (text) => {
        const call = parseProviderCall(text);
        const answer = (leaseEnvironment: Lease['environment']) =>
          answerProviderCall(ports, { call, leaseEnvironment });
        return call.run.regradeFrom
          ? answer({})
          : underAgentSlot({ slots: ports.slots, cwd, label: 'eval:agent' }, answer);
      });
    case 'judge':
      return answerOnStdout(io, (text) => {
        const call = parseJudgeCall(text);
        return underAgentSlot({ slots: ports.slots, cwd, label: 'eval:judge' }, (leaseEnvironment) =>
          answerJudgeCall(ports, settings, { call, leaseEnvironment }),
        );
      });
    case 'export':
      await exportRun({ fs: ports.fs, io, cwd, suiteFolders }, invocation.args);
      return 'succeeded';
    case 'run':
      sayWhenThePoolIsOff(ports);
      return runEval(performance, invocation.args);
  }
}

export function createEvalCommand(
  ports: EvalPorts,
  settings: EvalSettings,
  { suiteFolders }: Pick<EvalsConfig, 'suiteFolders'>,
): Command {
  return {
    name: 'evals',
    summary: 'Run a skill eval suite on promptfoo',
    async run(argv, io, { root, cwd, named }) {
      const namedConfig = named.config === undefined ? undefined : inside(cwd, named.config);
      let invocation: Invocation;
      try {
        invocation = parseInvocation(argv);
      } catch (error) {
        io.err(`${messageOf(error)}\n`);
        return 'invalidCall';
      }
      try {
        return await perform({ ports, settings, io, cwd: root, suiteFolders, namedConfig }, invocation);
      } catch (error) {
        io.err(`${messageOf(error)}\n`);
        return error instanceof InvalidCall ? 'invalidCall' : 'environmentFailed';
      }
    },
  };
}

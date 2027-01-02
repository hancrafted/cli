import { join } from 'node:path';

import { CONFIG_FILE } from '@hancrafted/config';
import type { AbsolutePath, CallPlace, Io, Outcome } from '@hancrafted/kernel';

import { absoluteFrom } from './absolute-path.pure.ts';
import { answersWithoutConfig, callOptionsOf, mayCreateConfig, readsConfigOfCommit } from './call-options.pure.ts';
import type { CallOptions } from './call-options.types.ts';
import { SECTIONS } from './compose.impure.ts';
import {
  callProblemText,
  lostOutputText,
  route,
  unexpectedErrorText,
  unknownCommandText,
  usageText,
} from './dispatch.pure.ts';
import type { RunningProcess, Surroundings } from './execute.types.ts';
import { readCallConfig } from './project-config.impure.ts';
import type { CallConfig } from './project-config.types.ts';
import { HANCRAFTED_VERSION } from './version.pure.ts';

interface Call extends CallOptions {
  readonly name: string;
}

const placeOf = ({ named }: Call, cwd: AbsolutePath): CallPlace => ({
  cwd,
  root: named.root === undefined ? cwd : absoluteFrom(cwd, named.root),
  named,
});

const ANSWERS_A_MISSING_ROOT_ITSELF = 'markdown';

const missingRootOf = (call: Call, { fs, cwd }: Surroundings): string | undefined =>
  call.name === ANSWERS_A_MISSING_ROOT_ITSELF || fs.kindOf(placeOf(call, cwd).root, true) === 'directory'
    ? undefined
    : `--root ${call.named.root ?? '.'} is not a folder that exists; name one that does`;

async function runCommand(call: Call, config: CallConfig | undefined, surroundings: Surroundings): Promise<Outcome> {
  const { io, cwd, commandsWith } = surroundings;
  const { name, argv, named } = call;
  const commands = commandsWith({ ...config, mayStamp: named.config === undefined });
  const command = commands.find((candidate) => candidate.name === name);
  if (command === undefined) {
    io.err(unknownCommandText(name, commands));
    return 'invalidCall';
  }
  const place = placeOf(call, cwd);
  const problem = config === undefined ? undefined : (call.problem ?? missingRootOf(call, surroundings));
  if (problem !== undefined) {
    io.err(callProblemText(name, problem));
    return 'invalidCall';
  }
  return command.run(argv, io, place);
}

async function refuse(call: Call | undefined, config: CallConfig, surroundings: Surroundings): Promise<Outcome> {
  surroundings.io.err(`${config.refusal.join('\n')}\n`);
  if (call?.name === 'markdown') await runCommand(call, config, surroundings);
  return 'invalidCall';
}

const creatableConfigOf = (call: Call | undefined, cwd: AbsolutePath): AbsolutePath | undefined =>
  call !== undefined && mayCreateConfig(call.name, call)
    ? (join(placeOf(call, cwd).root, CONFIG_FILE) as AbsolutePath)
    : undefined;

const isRefused = (call: Call | undefined, { refusal }: CallConfig, surroundings: Surroundings): boolean =>
  refusal.length > 0 && (call === undefined || missingRootOf(call, surroundings) === undefined);

async function runConfigured(call: Call | undefined, surroundings: Surroundings): Promise<Outcome> {
  const { io, fs, cwd, commandsWith, useExitCodes } = surroundings;
  const config = await readCallConfig(
    { fs, cwd, command: call?.name, named: call?.named.config, creatable: creatableConfigOf(call, cwd) },
    SECTIONS,
  );
  useExitCodes(config.exitCodes);
  if (call !== undefined && readsConfigOfCommit(call.name, call)) return runCommand(call, config, surroundings);
  if (isRefused(call, config, surroundings)) return refuse(call, config, surroundings);
  if (call !== undefined) return runCommand(call, config, surroundings);
  io.out(usageText(commandsWith({})));
  return 'helpShown';
}

function showVersion(argv: readonly string[], io: Io): Outcome {
  const { problem } = callOptionsOf(argv);
  if (problem === undefined) io.out(`${HANCRAFTED_VERSION}\n`);
  else io.err(callProblemText('version', problem));
  return problem === undefined ? 'succeeded' : 'invalidCall';
}

export async function execute(argv: readonly string[], surroundings: Surroundings): Promise<Outcome> {
  const { io, commandsWith } = surroundings;
  const routed = route(argv);
  if (routed.kind === 'version') return showVersion(routed.argv, io);
  if (routed.kind === 'usage') {
    if (!routed.asked) return runConfigured(undefined, surroundings);
    io.out(usageText(commandsWith({})));
    return 'succeeded';
  }
  const call = { name: routed.name, ...callOptionsOf(routed.argv) };
  return answersWithoutConfig(routed.name, call)
    ? runCommand(call, undefined, surroundings)
    : runConfigured(call, surroundings);
}

const STOPPED: readonly Outcome[] = ['interrupted', 'terminated'];

export async function endingEveryError(running: RunningProcess, work: () => Promise<Outcome>): Promise<void> {
  const { io } = running;
  let ended: Outcome | undefined;
  let isOutputLost = false;
  const end = (outcome: Outcome): void => {
    ended = outcome;
    running.endAs(isOutputLost && !STOPPED.includes(outcome) ? 'environmentFailed' : outcome);
  };
  running.watchFailures({
    lostOutput: (error) => {
      if (isOutputLost) return;
      isOutputLost = true;
      io.err(lostOutputText(error));
      if (ended !== undefined) end(ended);
    },
    uncaught: (error) => {
      io.err(unexpectedErrorText(error));
      running.stopAs('environmentFailed');
    },
  });
  try {
    end(await work());
  } catch (error) {
    io.err(unexpectedErrorText(error));
    end('environmentFailed');
  }
}

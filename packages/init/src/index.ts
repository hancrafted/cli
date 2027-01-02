export { askChoice } from './prompt/ask.impure.ts';
import type { Command } from '@hancrafted/kernel';

import { parseArgs, USAGE } from './command/args.pure.ts';
import { HELP } from './command/help.pure.ts';
import { runInit } from './command/init-command.impure.ts';
import type { InitPorts, InitSetup } from './command/session.types.ts';
import { renderCommand } from './render/render.impure.ts';
import { parseUpdateArgs, UPDATE_USAGE } from './update/args.pure.ts';
import { UPDATE_HELP } from './update/help.pure.ts';
import { runUpdate } from './update/update-command.impure.ts';
export { INIT_SECTION } from './config/init-section.pure.ts';
export type { InitConfig, InitSettings } from './config/init-config.types.ts';
export type { InitPorts, InitSetup } from './command/session.types.ts';

export function createInitCommand(ports: InitPorts, setup: InitSetup): Command {
  return {
    name: 'init',
    summary: 'Install the harness into a new project, or render it into a folder',
    run: async (argv, io, { root: cwd }) => {
      const args = parseArgs(argv);
      const session = { ports, cwd, io, ...setup };
      if (args.kind === 'help') {
        io.out(HELP);
        return 'succeeded';
      }
      if (args.kind === 'usage') {
        io.err(`${USAGE}\n`);
        return 'invalidCall';
      }
      return args.kind === 'render' ? renderCommand(args.rest, session) : runInit(args, session);
    },
  };
}

export function createUpdateCommand(ports: InitPorts, setup: InitSetup): Command {
  return {
    name: 'update',
    summary: 'Bring a harness made by init up to this binary',
    run: async (argv, io, { root: cwd }) => {
      const args = parseUpdateArgs(argv);
      if (args.kind === 'help') {
        io.out(UPDATE_HELP);
        return 'succeeded';
      }
      if (args.kind === 'usage') {
        io.err(`update: ${args.message}\n${UPDATE_USAGE}\n`);
        return 'invalidCall';
      }
      return runUpdate(args, { ports, cwd, io, ...setup });
    },
  };
}
